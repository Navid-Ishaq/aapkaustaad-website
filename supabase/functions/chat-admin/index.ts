import {madridToday,validDate,addMonths} from '../_shared/enrollment.ts';
import {context,checked,requireValue,strong,uuid} from '../_shared/security.ts';
import {collectMedia} from '../_shared/media-gc.ts';
const validEmail=(v:unknown):v is string=>typeof v==='string'&&v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
// R4.18.7B: configure account language only. Runtime enforcement belongs to C.
type DgtLanguage='en'|'es';
const validDgtLanguage=(v:unknown):v is DgtLanguage=>v==='en'||v==='es';
function dgtGrants(courses:any[],direct:any[],groups:any[]){
 return courses.filter(c=>c.active===true&&c.dgt_language_policy===true).flatMap(c=>{
  const a=direct.find(x=>x.course_id===c.id);const g=groups.filter(x=>x.course_id===c.id);
  const en=a?!!a.enabled&&!!a.en:g.some(x=>!!x.en),es=a?!!a.enabled&&!!a.es:g.some(x=>!!x.es);
  return en||es?[{course_id:c.id,en,es}]:[];
 });
}
async function dgtDirectory(admin:any,ids:string[]){
 const state=new Map<string,{eligible:boolean,language:DgtLanguage|null}>();
 if(!ids.length)return state;
 const courses=checked(await admin.from('learn_courses').select('id,active,dgt_language_policy').eq('active',true).eq('dgt_language_policy',true)) as any[];
 if(!courses.length){
  const policies=checked(await admin.from('learn_student_policy').select('user_id,dgt_language').in('user_id',ids)) as any[];
  for(const sid of ids){const language=policies.find(p=>p.user_id===sid)?.dgt_language;state.set(sid,{eligible:false,language:validDgtLanguage(language)?language:null});}
  return state;
 }
 const courseIds=courses.map(c=>c.id);
 const [direct,members,policies]=await Promise.all([
  admin.from('learn_access').select('user_id,course_id,enabled,en,es').in('user_id',ids).in('course_id',courseIds).then((r:any)=>checked(r) as any[]),
  admin.from('chat_memberships').select('user_id,class_id,chat_classes!inner(archived)').in('user_id',ids).eq('chat_classes.archived',false).then((r:any)=>checked(r) as any[]),
  admin.from('learn_student_policy').select('user_id,dgt_language').in('user_id',ids).then((r:any)=>checked(r) as any[]),
 ]);
 const classes=[...new Set(members.map(m=>m.class_id))];
 const groups=classes.length?checked(await admin.from('learn_groups').select('class_id,course_id,en,es').in('class_id',classes).in('course_id',courseIds)) as any[]:[];
 for(const sid of ids){
  const assigned=new Set(members.filter(m=>m.user_id===sid).map(m=>m.class_id));
  const eligible=dgtGrants(courses,direct.filter(x=>x.user_id===sid),groups.filter(g=>assigned.has(g.class_id))).length>0;
  const language=policies.find(p=>p.user_id===sid)?.dgt_language;
  state.set(sid,{eligible,language:validDgtLanguage(language)?language:null});
 }
 return state;
}
Deno.serve(async req=>{
 const c=await context(req);if(c.early)return c.early;
 const {admin,user,profile,reply}=c;
 if(profile.role!=='admin'||profile.must_change_password)return reply({error:'Administrator required'},403);
 try{
 const ownerId=checked(await admin.rpc('chat_owner_id'));
 requireValue(uuid(ownerId),'Owner setup is missing. Apply the owner migration first.');
 const isOwner=user.id===ownerId;
 const raw=await req.text();requireValue(new TextEncoder().encode(raw).length<=16000,'Request too large');
 const b=JSON.parse(raw);let result:unknown={ok:true};let target='';
 async function managedTarget(){
  requireValue(uuid(b.user_id),'Invalid account');
  requireValue(b.user_id!==ownerId,'Owner account is protected. Use your own password settings.');
  requireValue(b.user_id!==user.id,'Use your own account settings');
  const p=checked(await admin.from('chat_profiles').select('id,role,active,must_change_password').eq('id',b.user_id).single());
  requireValue(p&&(p.role==='student'||(isOwner&&p.role==='admin')),'Only the owner can manage Teacher Admin accounts');
  return p;
 }
 switch(b.action){
 case 'student-device-bulk':{
  requireValue(isOwner,'Only the owner can change all student device policies');
  requireValue(['disable','unlimited'].includes(b.operation)&&b.confirmation==='ALL STUDENTS','Explicit bulk confirmation required');
  const changed=await admin.rpc('student_device_bulk',{p_actor:user.id,p_action:b.operation,p_confirmation:b.confirmation});
  if(changed.error)return reply({error:'Bulk device policy not confirmed. Refresh and inspect current settings.'},409);
  return reply({data:changed.data});
 }
 case 'student-device-security':{
  requireValue(uuid(b.user_id),'Invalid student');
  requireValue(['list','enable','disable','remove','reset','logout','unlimited'].includes(b.operation),'Invalid device action');
  const result=await admin.rpc('student_device_admin',{p_actor:user.id,p_student:b.user_id,p_action:b.operation,
   p_device:b.device_id??null,p_revision:b.revision??null});
  if(result.error)return reply({error:'Device settings could not be saved or loaded. Reopen Device security and check the current registrations.'},409);
  return reply({data:result.data});
 }
 case 'preview-delete-class':
 case 'delete-class':{
  requireValue(isOwner,'Only the owner can delete a class');requireValue(uuid(b.class_id),'Invalid class');
  if(b.action==='preview-delete-class')return reply({data:checked(await admin.rpc('chat_class_delete_preview',{p_actor:user.id,p_class:b.class_id}))});
  requireValue(b.confirmation==='DELETE'&&typeof b.confirm_name==='string'&&Number.isSafeInteger(b.expected_count)&&b.expected_count>=0&&Number.isSafeInteger(b.expected_members)&&b.expected_members>=0&&Number.isSafeInteger(b.expected_revision)&&b.expected_revision>=0,'Preview and confirm class deletion first');
  const deleted=checked(await admin.rpc('chat_class_delete_execute',{p_actor:user.id,p_class:b.class_id,p_name:b.confirm_name,p_count:b.expected_count,p_members:b.expected_members,p_revision:b.expected_revision}));
  return reply({data:{...deleted as object,storage_cleanup_pending:!await collectMedia(admin)}});
 }
 case 'media-settings':{
  requireValue(uuid(b.class_id)&&['teacher_voice','student_voice','image_upload'].includes(b.setting)&&typeof b.enabled==='boolean','Invalid media setting');
  checked(await admin.from('chat_classes').update({[b.setting]:b.enabled}).eq('id',b.class_id).select('id').single());target=b.class_id+':'+b.setting;break;
 }
 case 'delete-account':{
  await managedTarget();
  requireValue(b.confirmation==='DELETE'&&validEmail(b.confirm_email),'Deletion confirmation required');
  const auth=await admin.auth.admin.getUserById(b.user_id);
  requireValue(!auth.error&&auth.data.user?.email?.toLowerCase()===b.confirm_email.trim().toLowerCase(),'Account email changed. Reload and confirm again.');
  // Stop existing sessions first. On any failure, the account stays revoked for a safe retry.
  checked(await admin.from('chat_profiles').update({active:false}).eq('id',b.user_id));
  const deletion=await admin.auth.admin.deleteUser(b.user_id,false);
  requireValue(!deletion.error,'Account deletion failed. Access stays revoked; retry after checking the migration.');
  target=b.user_id;result={ok:true};break;
 }
 case 'preview-cleanup':
 case 'cleanup-history':{
  requireValue(isOwner,'Only the owner can delete class history');
  requireValue(uuid(b.class_id)&&typeof b.before_date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(b.before_date),'Choose a class and valid cutoff date');
  if(b.action==='preview-cleanup')return reply({data:checked(await admin.rpc('chat_cleanup_preview',{p_actor:user.id,p_class:b.class_id,p_before:b.before_date}))});
  requireValue(b.confirmation==='DELETE'&&Number.isSafeInteger(b.expected_count)&&b.expected_count>=0&&Number.isSafeInteger(b.expected_revision)&&b.expected_revision>=0,'Preview and confirm deletion first');
  result=checked(await admin.rpc('chat_cleanup_execute',{p_actor:user.id,p_class:b.class_id,p_before:b.before_date,p_expected_count:b.expected_count,p_expected_revision:b.expected_revision}));
  // Cleanup audit is committed atomically inside the SQL function.
  return reply({data:{...result as object,storage_cleanup_pending:!await collectMedia(admin)}});
 }
 case 'list-accounts':{
  requireValue(b.kind==='students'||(b.kind==='teachers'&&isOwner),'Account list denied');
  const page=b.page??0;requireValue(Number.isInteger(page)&&page>=0&&page<=100000,'Invalid page');
  const search=b.search??'';requireValue(typeof search==='string'&&search.length<=150,'Invalid student search');
  requireValue(b.kind==='students'||!search,'Student search only');
  const term=search.trim();
  let query=admin.from('chat_profiles').select('id,display_name,role,active,must_change_password,created_at',{count:'exact'}).eq('role',b.kind==='teachers'?'admin':'student');
  if(term)query=query.ilike('display_name','%'+term.replace(/[\\%_]/g,(c:string)=>'\\'+c)+'%');
  const response=await query.order('created_at').order('id').range(page*25,page*25+25);
  const people=checked(response);
  requireValue(people,'Account list unavailable');
  const visible=people.slice(0,25);
  const accounts=await Promise.all(visible.map(async p=>{
   const auth=await admin.auth.admin.getUserById(p.id);requireValue(!auth.error&&auth.data.user,'Could not load account email');
   return {...p,email:auth.data.user.email||'',is_owner:p.id===ownerId};
  }));
  const memberships=visible.length?checked(await admin.from('chat_memberships').select('*').in('user_id',visible.map(p=>p.id))):[];
  const dgt=b.kind==='students'?await dgtDirectory(admin,visible.map(p=>p.id)):new Map<string,{eligible:boolean,language:DgtLanguage|null}>();
  const dgtPolicyActive=b.kind==='students'?checked(await admin.from('learn_settings').select('dgt_language_enforced').single()).dgt_language_enforced===true:false;
  const accountRows=b.kind==='students'?accounts.map(p=>({...p,dgt_policy_active:dgtPolicyActive,dgt_eligible:dgt.get(p.id)?.eligible===true,dgt_language:dgt.get(p.id)?.language??null})):accounts;
  return reply({data:{is_owner:isOwner,accounts:accountRows,memberships,has_more:people.length>25,total:response.count}});
 }
 case 'dgt-language-save':{
  const p=await managedTarget();requireValue(p.role==='student','Student required');
  requireValue(validDgtLanguage(b.language)&&(b.expected_language===null||validDgtLanguage(b.expected_language)),'Choose English or Spanish');
  const sid=b.user_id;const state=(await dgtDirectory(admin,[sid])).get(sid);
  requireValue((state?.language??null)===b.expected_language,'Language changed elsewhere. Refresh the directory.');
  const changed=await admin.rpc('learn_dgt_set_language',{p_user:sid,p_expected:b.expected_language,p_language:b.language});
  if(changed.error){const allowed=['Finish the active DGT exam before changing the language.','Language changed elsewhere. Refresh the directory.'];return reply({error:allowed.includes(changed.error.message)?changed.error.message:'Language save failed. Refresh the directory and try again.'},400);}
  requireValue(changed.data?.dgt_language===b.language,'Language save not confirmed. Refresh the directory.');
  target=sid;result={dgt_language:changed.data.dgt_language};break;
 }
 case 'create-class':
 case 'rename-class':{
  requireValue(typeof b.name==='string'&&b.name.trim().length>0&&b.name.trim().length<=100,'Class name must contain 1â€“100 characters');
  if(b.action==='create-class')result=checked(await admin.from('chat_classes').insert({name:b.name.trim()}).select().single());
  else{requireValue(uuid(b.class_id),'Invalid class');result=checked(await admin.from('chat_classes').update({name:b.name.trim()}).eq('id',b.class_id).select().single());}
  target=b.class_id||'new';break;
 }
 case 'archive-class':
  requireValue(uuid(b.class_id)&&typeof b.archived==='boolean','Invalid class');
  checked(await admin.from('chat_classes').update({archived:b.archived}).eq('id',b.class_id));target=b.class_id;break;
 case 'create-student':
 case 'create-teacher':{
  const teacher=b.action==='create-teacher';requireValue(!teacher||isOwner,'Only the owner can create Teacher Admins');
  requireValue(typeof b.name==='string'&&b.name.trim().length>0&&b.name.trim().length<=80,'Name must contain 1â€“80 characters');
  requireValue(validEmail(b.email),'Valid email required');requireValue(strong(b.password),'Use 8â€“128 characters with uppercase, lowercase, number and symbol');
  let ids:string[]=[];let expiry:string|null=null;let courseRows:any[]=[];let welcomeCourses:any[]=[];let inactivityDays=7;let requestedDgtLanguage:DgtLanguage|null=null;let dgtLanguage:DgtLanguage|null=null;let enrollmentGroups:any[]=[];
  if(!teacher){
   const e=b.enrollment??{duration:3,courses:[]};const today=madridToday();requireValue(e&&typeof e==='object','Invalid enrollment');
   requireValue(e.dgt_language==null||validDgtLanguage(e.dgt_language),'Invalid DGT language');requestedDgtLanguage=e.dgt_language??null;
   if(e.duration==='custom'){requireValue(validDate(e.expires_on)&&e.expires_on>=today,'Invalid expiry date');expiry=e.expires_on;}
   else{requireValue([2,3,4].includes(e.duration),'Choose 2, 3, 4 months or a custom date');expiry=addMonths(today,e.duration);}
   requireValue(Array.isArray(e.courses)&&e.courses.length<=100,'Invalid courses');const selected=new Set<string>();
   for(const x of e.courses){requireValue(x&&uuid(x.course)&&!selected.has(x.course)&&typeof x.en==='boolean'&&typeof x.es==='boolean'&&(x.en||x.es),'Invalid course or languages');selected.add(x.course);courseRows.push({course_id:x.course,en:x.en,es:x.es,enabled:true,expires_on:expiry});}
   const courses=checked(await admin.from('learn_courses').select('id,name,code,active,dgt_language_policy').eq('active',true));requireValue(courseRows.every(x=>courses.some((c:any)=>c.id===x.course_id)),'Course unavailable');
   const settings=checked(await admin.from('learn_settings').select('inactivity_days,auto_block,expiry_enabled').single());inactivityDays=settings.auto_block?settings.inactivity_days:0;
   welcomeCourses=courses;
  }
  if(!teacher){
   requireValue(Array.isArray(b.class_ids)&&b.class_ids.length<=100&&b.class_ids.every(uuid),'Invalid classes');
   ids=[...new Set<string>(b.class_ids)];
   requireValue(ids.length>0||courseRows.length>0,'Choose at least one class or learning course');
   if(ids.length){const classes=checked(await admin.from('chat_classes').select('id').in('id',ids).eq('archived',false));
   requireValue(classes&&classes.length===ids.length,'Some classes are unavailable');}
  }
  if(!teacher){
   enrollmentGroups=ids.length?checked(await admin.from('learn_groups').select('course_id,en,es').in('class_id',ids)):[];
   const grants=dgtGrants(welcomeCourses,courseRows,enrollmentGroups);
   dgtLanguage=requestedDgtLanguage??'en';
   if(grants.length){
    // Legacy clients that do not send the new field retain a deterministic single-language default.
    dgtLanguage=requestedDgtLanguage??(grants.some(x=>x.en)?'en':'es');
    const marked=new Set(welcomeCourses.filter(c=>c.dgt_language_policy===true).map(c=>c.id));
    for(const row of courseRows)if(marked.has(row.course_id)){row.en=dgtLanguage==='en';row.es=dgtLanguage==='es';}
   }
  }
  const {data,error}=await admin.auth.admin.createUser({email:b.email.trim(),password:b.password,email_confirm:true});
  requireValue(!error&&data.user,'Account could not be created. Check the email/password; an account may already exist.');
  target=data.user.id;
  try{
   checked(await admin.from('chat_profiles').insert({id:target,display_name:b.name.trim(),role:teacher?'admin':'student',must_change_password:false}));
   if(ids.length)checked(await admin.from('chat_memberships').insert(ids.map(class_id=>({class_id,user_id:target}))));
   if(!teacher&&expiry){
    checked(await admin.from('learn_student_policy').insert({user_id:target,default_expires_on:expiry,...(dgtLanguage?{dgt_language:dgtLanguage}:{})}));
    if(courseRows.length)checked(await admin.from('learn_access').insert(courseRows.map(x=>({...x,user_id:target}))));
    welcomeCourses=welcomeCourses.flatMap(c=>{
     const direct=courseRows.find(x=>x.course_id===c.id);const g=enrollmentGroups.filter((x:any)=>x.course_id===c.id);
     const en=direct?direct.en:g.some((x:any)=>x.en),es=direct?direct.es:g.some((x:any)=>x.es);
     if(!en&&!es)return [];
     return [{...c,en:c.dgt_language_policy===true&&dgtLanguage?dgtLanguage==='en':en,es:c.dgt_language_policy===true&&dgtLanguage?dgtLanguage==='es':es}];
    });
   }
  }catch(error){await admin.from('chat_profiles').update({active:false}).eq('id',target);await admin.auth.admin.deleteUser(target);throw error;}
  result={id:target,...(expiry?{expires_on:expiry,courses:welcomeCourses,inactivity_days:inactivityDays}:{})};break;
 }
 case 'assign':
 case 'remove':{
  const p=await managedTarget();requireValue(p.role==='student'&&uuid(b.class_id),'Invalid student or class');
  if(b.action==='assign'){
   const cl=checked(await admin.from('chat_classes').select('archived').eq('id',b.class_id).single());requireValue(cl&&!cl.archived,'Class is archived');
   checked(await admin.from('chat_memberships').upsert({class_id:b.class_id,user_id:b.user_id}));
  }else checked(await admin.from('chat_memberships').delete().eq('class_id',b.class_id).eq('user_id',b.user_id));
  target=b.user_id+':'+b.class_id;break;
 }
 case 'revoke':{
  await managedTarget();
  checked(await admin.from('chat_profiles').update({active:false}).eq('id',b.user_id));
  const ban=await admin.auth.admin.updateUserById(b.user_id,{ban_duration:'876000h'});
  target=b.user_id;result={ok:true,auth_ban_applied:!ban.error};break;
 }
 case 'restore':{
  await managedTarget();
  const unban=await admin.auth.admin.updateUserById(b.user_id,{ban_duration:'none'});requireValue(!unban.error,'Login could not be restored. Access remains revoked.');
  checked(await admin.from('chat_profiles').update({active:true}).eq('id',b.user_id));target=b.user_id;break;
 }
 case 'rename-account':{
  await managedTarget();requireValue(typeof b.name==='string'&&b.name.trim().length>0&&b.name.trim().length<=80,'Name must contain 1â€“80 characters');
  checked(await admin.from('chat_profiles').update({display_name:b.name.trim()}).eq('id',b.user_id));target=b.user_id;break;
 }
 case 'change-email':{
  await managedTarget();requireValue(validEmail(b.email),'Valid email required');
  const updated=await admin.auth.admin.updateUserById(b.user_id,{email:b.email.trim(),email_confirm:true});
  requireValue(!updated.error,'Email could not be changed. It may already be in use.');target=b.user_id;break;
 }
 case 'reset-password':{
  await managedTarget();requireValue(strong(b.password),'Use 8â€“128 characters with uppercase, lowercase, number and symbol');
  const updated=await admin.auth.admin.updateUserById(b.user_id,{password:b.password});
  requireValue(!updated.error,'Password reset failed. Please try again; the existing password remains unchanged.');
  checked(await admin.from('chat_profiles').update({must_change_password:false}).eq('id',b.user_id));target=b.user_id;break;
 }
 default:return reply({error:'Unknown action'},400);
 }
 const audit=await admin.from('chat_admin_audit').insert({actor_id:user.id,action:b.action,target});
 return reply({data:result,audit_recorded:!audit.error});
 }catch(e){return reply({error:e instanceof Error?e.message:'Operation failed'},400);}
});
