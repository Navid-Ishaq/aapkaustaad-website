import {isVisualCode,decodeVisual,visualData} from './visual-code.js';
import {validateTeaching} from './teaching.js';
import {makeOrders,applyOrders} from './option-shuffle.js';
import {madridToday,validDate} from '../_shared/enrollment.ts';
import {context,checked,requireValue,uuid} from '../_shared/security.ts';
Deno.serve(async req=>{
 const c=await context(req,3000000);if(c.early)return c.early;
 const {admin,user,profile,reply}=c; const teacher=profile.role==='admin';
 if(profile.must_change_password)return reply({error:'Change password first'},403);
 try{
 const raw=await req.text();requireValue(raw.length<=3000000,'Request too large');const b=JSON.parse(raw);requireValue(raw.length<=65536||teacher&&(b.action==='editor-upload'||b.action==='editor-save'&&raw.length<=524288),'Request too large');
 const table=(n:string)=>admin.from('learn_'+n);
 const id=(v:unknown)=>{requireValue(uuid(v),'Invalid ID');return v as string;};
 const get=async(n:string,v:unknown)=>checked(await table(n).select('*').eq('id',id(v)).single());
 const owner=async()=>requireValue(teacher&&checked(await admin.rpc('chat_owner_id'))===user.id,'Owner required');
 const text=(v:unknown)=>{requireValue(typeof v==='string'&&v.trim().length>0&&v.length<=150,'Invalid text');return (v as string).trim();};
 if(b.action==='questions-batch'&&!teacher)return reply({error:'Students use one question at a time.'},403);
 const studentActions=['home','library','start','answer','finish','review','question','questions-batch','resume','practice-flashcard'];
 let policy:any=null;
 if(!teacher&&studentActions.includes(b.action)){
  policy=checked(await admin.rpc('learn_activity_check',{p_user:user.id,p_touch:true}));
  if(policy.suspended_at&&b.action!=='home')return reply({error:'Learning access suspended due to inactivity. Contact the academy.'},403);
 }
 // R4.18.7C: central DGT policy controls language only, never course eligibility.
 const dgtRuntime=async(sid:string)=>{const r=checked(await admin.rpc('learn_dgt_runtime',{p_user:sid}));requireValue(r&&typeof r.enforced==='boolean'&&['en','es'].includes(r.language),'DGT language policy unavailable');return r;};
 let currentDgt:Promise<any>|undefined;
 const access=async(cid:string,describe=false)=>{
  const course=await get('courses',cid);const mock_exam=course.code==='DGT-MOCK';if(teacher)return {en:true,es:true,mock_exam};requireValue(course.active,'Course unavailable');
  const direct=checked(await table('access').select('*').eq('user_id',user.id).eq('course_id',cid).maybeSingle());
  const expires_on=direct?.expires_on??policy?.default_expires_on??null;
  const expired=!!policy?.expiry_enabled&&!!expires_on&&madridToday()>expires_on;
  const reason=policy?.suspended_at?'Inactivity suspension':expired?'Course access expired':null;
  const gate=async(p:any)=>{if(reason&&!describe)throw new Error(reason);const config=course.dgt_language_policy===true?await (currentDgt??=dgtRuntime(user.id)):null;return {...p,mock_exam,...(config?.enforced?{en:config.language==='en',es:config.language==='es',dgt_single:true}:{}),expires_on,reason};};
  if(direct){requireValue(direct.enabled&&(direct.en||direct.es),'Course access blocked');return gate(direct);}
  const memberships=checked(await admin.from('chat_memberships').select('class_id,chat_classes!inner(archived)').eq('user_id',user.id).eq('chat_classes.archived',false));
  requireValue(memberships.length>0,'Course not assigned');
  const groups=checked(await table('groups').select('en,es').eq('course_id',cid).in('class_id',memberships.map((m:any)=>m.class_id)));
  const en=groups.some((g:any)=>g.en),es=groups.some((g:any)=>g.es);requireValue(en||es,'Course not assigned');return gate({en,es});
 };
 const test=async(tid:unknown)=>{const t=await get('tests',tid);const s=await get('sections',t.section_id);const p=await access(s.course_id);requireValue(teacher||t.published,'Test unavailable');return {t,s,p};};
 const images=async(a:string[]=[])=>Promise.all(a.map(async x=>{if(isVisualCode(x))return visualData(x);if(x.startsWith('https://'))return x;const r=checked(await admin.storage.from('alnoor-learning').createSignedUrl(x,3600));return r.signedUrl;}));
 const languages=(qs:any[],p:any)=>({...(p.dgt_single?{dgt_single:true}:{}),es:!!p.es&&qs.every(q=>!!q.es?.trim()&&q.opts.every((o:any)=>!!o[0]?.trim())),en:!!p.en&&qs.every(q=>!!q.en?.trim()&&q.opts.every((o:any)=>!!o[1]?.trim()))});
 const validYoutube=function(value: string){try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port)return false;const host=u.hostname;const id=host==='youtu.be'?u.pathname.slice(1):['youtube.com','www.youtube.com','m.youtube.com'].includes(host)?(u.pathname==='/watch'?u.searchParams.get('v'):(/^\/(shorts|live)\//.test(u.pathname)?u.pathname.split('/')[2]:null)):null;return typeof id==='string'&&/^[A-Za-z0-9_-]{11}$/.test(id);}catch{return false;}};
 const dedicated=(v:unknown)=>{if(typeof v!=='string'||!v.trim()||v.length>2048||/[\u0000-\u0020\u007f]/.test(v.trim()))return false;try{const u=new URL(v.trim());return /^https?:\/\//i.test(v.trim())&&!!u.hostname&&!u.username&&!u.password&&(u.protocol==='https:'||u.protocol==='http:');}catch{return false;}};
 const videoKeys=['en','es','en_pa','es_pa'];
 const questionLang=(l:string)=>l.split('_')[0];
 const videoAvailable=(q:any,l:string)=>!!q[questionLang(l)]?.trim()&&q.opts.every((o:any)=>!!o[questionLang(l)==='es'?0:1]?.trim());
 const videoFields=(q:any,p:any)=>Object.fromEntries(videoKeys.filter(l=>p[questionLang(l)]).map(l=>['youtube_'+l,dedicated(q['youtube_'+l])?q['youtube_'+l]:'']));
 const progress=(qs:any[])=>qs.map(q=>Object.fromEntries(videoKeys.map(l=>[l,videoAvailable(q,l)?dedicated(q['youtube_'+l]):null])));
 const sameLesson=(a:any,b:any)=>!!b&&JSON.stringify([a.es,a.en,a.opts,a.correct,a.imgs??[],a.refs??[],a.feedback_text??''])===JSON.stringify([b.es,b.en,b.opts,b.correct,b.imgs??[],b.refs??[],b.feedback_text??'']);
 const reference=async(q:any,sign=images,p:any={en:true,es:true})=>({refs:await sign(q.refs),...(Array.isArray(q.learning_imgs)&&q.learning_imgs.length?{learning_imgs:await sign(q.learning_imgs)}:{}),feedback_text:typeof q.feedback_text==='string'?q.feedback_text:'',youtube_url:typeof q.youtube_url==='string'&&validYoutube(q.youtube_url)?q.youtube_url:'',...videoFields(q,p)});
 const publicTeaching=(q:any,reveal=true,p:any={})=>{try{const {titles,...content}=validateTeaching(q.teaching,q.opts.length);if(p.dgt_single)content.vocabulary=content.vocabulary.map((row:any[])=>[p.en?row[0]:'',p.es?row[1]:'',row[2],row[3]]);if(reveal)return content;const safe=(x:any)=>({title:x.title,question:x.question,options:x.options});return {...content,roman:safe(content.roman),urdu:safe(content.urdu)};}catch{return undefined;}};
 const clean=async(q:any,p:any,reveal=false,showReference=reveal,sign=images,source=false)=>({...(source&&reveal&&typeof q.mock_source?.code==='string'&&/^T[1-9]\d*Q[1-9]\d*$/.test(q.mock_source.code)?{source_code:q.mock_source.code}:{}),es:p.es?q.es:'',en:p.en?q.en:'',opts:q.opts.map((o:any)=>[p.es?o[0]:'',p.en?o[1]:'']),imgs:await sign(q.imgs),...(reveal?{correct:q.correct}:{}),...((reveal||showReference)&&q.teaching?{teaching:publicTeaching(q,reveal||teacher,p),...(teacher?{teachingCorrect:q.correct}:{})}:{}),...(showReference?await reference(q,sign,p):{})});
 // Batch signing avoids a separate storage request for each image; URLs remain private and expire.
 const batchQuestions=async(qs:any[],p:any,a:any)=>{
  const showReference=!!a.finished_at||a.mode==='practice';
  const paths=[...new Set<string>(qs.flatMap((q:any)=>[...(q.imgs??[]),...(showReference?[...(q.refs??[]),...(Array.isArray(q.learning_imgs)?q.learning_imgs:[])]:[])]).filter((x:string)=>!x.startsWith('https://')&&!isVisualCode(x)))];
  const signed=new Map<string,string>();
  for(let i=0;i<paths.length;i+=100){
   const part=paths.slice(i,i+100);
   const rows=checked(await admin.storage.from('alnoor-learning').createSignedUrls(part,3600));
   for(const row of rows){requireValue(!row.error&&typeof row.path==='string'&&typeof row.signedUrl==='string'&&!!row.signedUrl,'Image signing failed');signed.set(row.path,row.signedUrl);}
   requireValue(part.every(x=>signed.has(x)),'Missing signed image');
  }
  const sign=async(paths:string[]=[])=>paths.map(x=>{if(isVisualCode(x))return visualData(x);if(x.startsWith('https://'))return x;const url=signed.get(x);if(!url)throw new Error('Missing signed image');return url;});
  return Promise.all(qs.map((q:any,i:number)=>clean(q,p,!!a.finished_at||a.mode==='practice'&&a.answers[i]!==undefined,showReference,sign,!!a.finished_at)));
 };
 const touch=async(cid:string,p:any)=>{if(!teacher&&p.user_id)checked(await table('access').update({last_activity:new Date().toISOString()}).eq('user_id',user.id).eq('course_id',cid));};
 if(b.action==='home'){
  const all=checked(await table('courses').select('*').order('name'));const courses=[];for(const x of all){try{const a=await access(x.id,true);courses.push({...x,expires_on:a.expires_on??null,reason:a.reason??null});}catch{}}
  return reply({teacher,name:profile.display_name,courses,policy});
 }
 if(b.action==='library'){
  const cid=id(b.course);const p=await access(cid);const sections=checked(await table('sections').select('*').eq('course_id',cid).order('name'));let tests:any[]=[];
  if(sections.length){let query=table('tests').select('id,section_id,number,name,minutes,max_errors,published'+(teacher?',link_group':'')).in('section_id',sections.map((s:any)=>s.id)).order('number');if(!teacher)query=query.eq('published',true);tests=checked(await query);}
  const statuses:any={};if(tests.length){const rows=checked(await table('attempts').select('test_id,passed,finished_at').eq('user_id',user.id).in('test_id',tests.map(t=>t.id)).not('finished_at','is',null).order('finished_at',{ascending:false}).limit(1000));for(const r of rows)if(!(r.test_id in statuses))statuses[r.test_id]=r.passed;}
  return reply({sections,tests,statuses,permissions:{en:p.en,es:p.es,...(p.dgt_single?{dgt_single:true}:{})}});
 }
 const selectedIndices=(questions:any[],indices:any):number[]|null=>{
  if(indices==null)return null;
  requireValue(Array.isArray(indices)&&indices.length===30&&indices.every((v:any,i:number)=>Number.isInteger(v)&&v>=0&&v<questions.length&&(i===0||v>indices[i-1])),'Invalid saved question selection');
  return indices;
 };
 if(b.action==='start'){
  const {t,s,p:allowed}=await test(b.test);requireValue(!allowed.mock_exam||(b.mode==='exam'&&b.timed===true),'Mock exams require timed exam mode');const indices=selectedIndices(t.questions,t.active_question_indices);requireValue(!teacher||!indices||b.selection_v===1,'Refresh the Learning Platform before starting this test');const source=indices?indices.map(i=>t.questions[i]):t.questions;const p=languages(source,allowed);requireValue(p.es||p.en,'No permitted language for this test');requireValue(['exam','practice'].includes(b.mode),'Invalid mode');await touch(s.course_id,p);
  const config=checked(await table('settings').select('shuffle_options,shuffle_practice,shuffle_exam,shuffle_teacher').single());
  const orders=b.mode==='exam'&&(!teacher||config.shuffle_teacher)&&config.shuffle_options&&config.shuffle_exam?makeOrders(source):null;
  const presented=applyOrders(source,orders);
  const a=checked(await table('attempts').insert({question_indices:indices,option_order:orders,...(p.dgt_single&&b.mode==='exam'?{dgt_language_at_start:p.en?'en':'es'}:{}),user_id:user.id,test_id:t.id,test_revision:t.revision,section_at_start:t.section_id,mode:b.mode,deadline:b.mode==='exam'&&b.timed===true?new Date(Date.now()+t.minutes*60000).toISOString():null}).select('id,started_at,deadline').single());
  return reply({attempt:a,...(teacher&&indices?{source_indices:indices}:{}),shuffled:orders!==null,questions:presented.map((q:any)=>({es:p.es?q.es:'',en:p.en?q.en:'',opts:q.opts.map((o:any)=>[p.es?o[0]:'',p.en?o[1]:'']),imgs:[]})),minutes:t.minutes,max_errors:t.max_errors,permissions:p});
 }
 if(['answer','finish','review','question','questions-batch','resume','practice-flashcard'].includes(b.action)){
  const a=await get('attempts',b.attempt);requireValue(a.user_id===user.id,'Attempt denied');const {t,s,p:allowed}=await test(a.test_id);const version=a.test_revision??1;const saved=version!==(t.revision??1)?checked(await table('test_revisions').select('questions,max_errors').eq('test_id',t.id).eq('revision',version).single()):t;const indices=selectedIndices(saved.questions,a.question_indices);const original=(indices??saved.questions.map((_:any,i:number)=>i)).map((sourceIndex:number,i:number)=>{const x=saved.questions[sourceIndex];const latest=t.questions[sourceIndex];return version!==(t.revision??1)&&sameLesson(x,latest)&&!(a.option_order?.[i]?.some((v:number,j:number)=>v!==j))?{...x,...(a.mode==='practice'?{teaching:latest.teaching}:{}),youtube_url:latest.youtube_url??'',...Object.fromEntries(videoKeys.map(l=>['youtube_'+l,latest['youtube_'+l]??'']))}:x;});const q=applyOrders(original,a.option_order);const p=languages(q,allowed);requireValue(p.es||p.en,'No permitted language for this test');
  if(b.action==='practice-flashcard'){
   requireValue(a.mode==='practice'&&!a.finished_at,'Flashcards are available only in active practice');
   requireValue(!a.deadline||Date.now()<Date.parse(a.deadline),'Practice time expired');
   const i=b.index;requireValue(Number.isInteger(i)&&i>=0&&i<q.length,'Invalid question');
   const x=q[i];requireValue(Number.isInteger(x.correct)&&x.correct>=0&&x.correct<x.opts.length,'Correct answer unavailable');
   return reply({permissions:p,question:{es:p.es?x.es:'',en:p.en?x.en:'',opts:x.opts.map((o:any)=>[p.es?o[0]:'',p.en?o[1]:'']),imgs:await images(x.imgs),correct:x.correct}});
  }
  if(b.action==='resume'){
   requireValue(!teacher||!indices||b.selection_v===1,'Refresh the Learning Platform before resuming this test');
   const course=await get('courses',s.course_id);
   return reply({attempt:{id:a.id,started_at:a.started_at,deadline:a.deadline},shuffled:a.option_order!=null,...(teacher&&indices?{source_indices:indices}:{}),mode:a.mode,answers:a.answers,permissions:p,course:{id:course.id,name:course.name,code:course.code},test:{id:t.id,name:t.name,minutes:t.minutes,max_errors:saved.max_errors},questions:await batchQuestions(q,p,a),result:a.finished_at?{score:a.score,total:a.total,passed:a.passed,seconds:a.seconds}:null});
  }
  if(b.action==='questions-batch')return reply({questions:await batchQuestions(q,p,a),permissions:p,finished:!!a.finished_at});
  if(b.action==='question'){const i=b.index;requireValue(Number.isInteger(i)&&i>=0&&i<q.length,'Invalid question');return reply({question:await clean(q[i],p,!!a.finished_at||a.mode==='practice'&&a.answers[i]!==undefined,!!a.finished_at||a.mode==='practice',images,!!a.finished_at),permissions:p});}
  if(b.action==='review'){requireValue(a.finished_at,'Finish first');return reply({questions:await Promise.all(q.map((x:any)=>clean(x,p,true,true,images,true))),result:a});}
  requireValue(!a.finished_at,'Attempt already finished');
  if(b.action==='answer'){
   requireValue(a.mode==='practice'||!a.deadline||Date.now()<=Date.parse(a.deadline),'Time expired');const i=b.index,v=b.value;requireValue(Number.isInteger(i)&&i>=0&&i<q.length&&Number.isInteger(v)&&v>=0&&v<q[i].opts.length,'Invalid answer');
   requireValue(a.mode!=='practice'||a.answers[i]===undefined,'Practice answer already recorded');
   checked(await table('attempts').update({answers:{...a.answers,[i]:v}}).eq('id',a.id).eq('answers',JSON.stringify(a.answers)).is('finished_at',null).select('id').single());await touch(s.course_id,p);
   return reply(a.mode==='practice'?{permissions:p,correct:q[i].correct,...(q[i].teaching?{teaching:publicTeaching(q[i],true,p)}:{}),...await reference(q[i],images,p)}:{ok:true,permissions:p});
  }
  const score=q.filter((x:any,i:number)=>a.answers[i]===x.correct).length;const now=Date.now();const result={score,total:q.length,passed:q.length-score<=saved.max_errors,seconds:Math.max(0,Math.floor((Math.min(now,a.deadline?Date.parse(a.deadline):now)-Date.parse(a.started_at))/1000)),finished_at:new Date(now).toISOString()};
  checked(await table('attempts').update(result).eq('id',a.id).eq('answers',JSON.stringify(a.answers)).is('finished_at',null).select('id').single());return reply({permissions:p,result:{...a,...result},questions:await Promise.all(q.map((x:any)=>clean(x,p,true,true,images,true)))});
 }
 requireValue(teacher,'Administrator required');
 if(b.action==='option-shuffle-settings'){
  requireValue(typeof b.enabled==='boolean'&&typeof b.practice==='boolean'&&typeof b.exam==='boolean'&&(b.teacher===undefined||typeof b.teacher==='boolean'),'Invalid shuffle settings');
  checked(await table('settings').update({shuffle_options:b.enabled,shuffle_practice:false,shuffle_exam:b.exam,...(b.teacher===undefined?{}:{shuffle_teacher:b.teacher})}).eq('id',true).select('id').single());
  return reply({ok:true});
 }
 // R4.15 admin-only course templates and versioned teaching content.
 if(b.action==='visual-template'||b.action==='visual-template-save'){
  requireValue(teacher,'Administrator required');
  const course=await get('courses',b.course);
  if(b.action==='visual-template-save'){
   requireValue(typeof b.value==='string'&&b.value.trim().length>0&&b.value.length<=12000,'Invalid visual template length');
   checked(await table('teaching_templates').upsert({course_id:course.id,visual_prompt:b.value.trim(),updated_at:new Date().toISOString()},{onConflict:'course_id'}));
  }
  const templates=checked(await table('teaching_templates').select('visual_prompt').eq('course_id',course.id).maybeSingle());
  return reply({ok:true,course:{id:course.id,name:course.name,code:course.code},prompt:templates?.visual_prompt??null});
 }
 if(b.action==='teaching-template'||b.action==='teaching-template-save'){
  const course=await get('courses',b.course);
  if(b.action==='teaching-template-save'){
   requireValue(b.kind==='prompt'||b.kind==='description','Invalid template kind');
   requireValue(typeof b.value==='string'&&b.value.trim().length>0&&b.value.length<=(b.kind==='prompt'?12000:5000),'Invalid template length');
   checked(await table('teaching_templates').upsert({course_id:course.id,[b.kind]:b.value.trim(),updated_at:new Date().toISOString()},{onConflict:'course_id'}));
  }
  const templates=checked(await table('teaching_templates').select('prompt,description').eq('course_id',course.id).maybeSingle());
  return reply({course:{id:course.id,name:course.name,code:course.code},prompt:templates?.prompt??null,description:templates?.description??null});
 }
 if(b.action==='teaching-save'){
  const t=await get('tests',b.test),i=b.index;
  requireValue(Number.isInteger(i)&&i>=0&&i<t.questions.length,'Invalid question');
  if(b.revision!==t.revision)return reply({error:'This test was edited elsewhere. Reload before saving.'},409);
  const current=t.questions[i],next={...current};
  if(b.teaching===null)delete next.teaching;else next.teaching=validateTeaching(b.teaching,current.opts.length);
  if(JSON.stringify(next)===JSON.stringify(current))return reply({ok:true,revision:t.revision});
  const qs=t.questions.slice();qs[i]=next;
  const updated=await table('tests').update({questions:qs,edited_by:user.id}).eq('id',t.id).eq('revision',b.revision).select('revision').maybeSingle();
  if(updated.error)throw updated.error;if(!updated.data)return reply({error:'Concurrent edit detected. Reload before saving.'},409);
  return reply({ok:true,revision:updated.data.revision});
 }
 // Admin-only teaching snapshot; never records an answer or changes the attempt.
 if(b.action==='question-snapshot'){
  const a=await get('attempts',b.attempt);requireValue(a.user_id===user.id,'Attempt denied');
  const t=await get('tests',a.test_id);const revision=b.edited===true?(t.revision??1):(a.test_revision??1);
  const saved=revision===(t.revision??1)?t:checked(await table('test_revisions').select('questions').eq('test_id',t.id).eq('revision',revision).single());
  const i=b.index;requireValue(Number.isInteger(i)&&i>=0&&i<saved.questions.length,'Invalid question');
  return reply({test:{id:t.id,name:t.name,number:t.number,revision},question:await clean(saved.questions[i],{es:true,en:true},true,false),total:saved.questions.length});
 }
 // Export reads only latest test content, with fresh signed URLs; no student records.
 if(b.action==='export-courses')return reply({courses:checked(await table('courses').select('id,name,code,active').order('name'))});
 if(b.action==='export-sections'){
  const course=await get('courses',b.course);
  return reply({course,sections:checked(await table('sections').select('id,name,course_id').eq('course_id',course.id).order('name').order('id'))});
 }
 if(b.action==='export-tests'){
  const section=await get('sections',b.section);
  const page=b.page??0;requireValue(Number.isSafeInteger(page)&&page>=0&&page<=100000,'Invalid page');
  const tests=checked(await table('tests').select('id,number,name,published,revision').eq('section_id',section.id).order('number').order('id').range(page*100,page*100+99));
  return reply({tests,more:tests.length===100});
 }
 if(b.action==='export-test'){
  const t=await get('tests',b.test);const section=await get('sections',t.section_id);const course=await get('courses',section.course_id);
  const questions=t.questions;
  return reply({course,section,test:{id:t.id,number:t.number,name:t.name,minutes:t.minutes,max_errors:t.max_errors,published:t.published,revision:t.revision},questions});
 }

 if(b.action==='export-image'){
  const t=await get('tests',b.test);
  let imageQuestions=t.questions;
  if(b.attempt!==undefined){
   const a=await get('attempts',b.attempt);requireValue(a.user_id===user.id&&a.test_id===t.id,'Attempt denied');
   const revision=a.test_revision??1;requireValue(b.revision===revision,'Snapshot revision mismatch');
   if(revision!==(t.revision??1))imageQuestions=checked(await table('test_revisions').select('questions').eq('test_id',t.id).eq('revision',revision).single()).questions;
  }else requireValue(b.revision===t.revision,'Test changed during export; retry');
  const i=b.index,j=b.image,field=b.field;
  requireValue(Number.isInteger(i)&&i>=0&&i<imageQuestions.length&&(field==='imgs'||field==='refs'||field==='learning_imgs')&&Number.isInteger(j)&&j>=0,'Invalid image selection');
  const path=imageQuestions[i][field]?.[j];
  requireValue(typeof path==='string'&&path.length>0,'Invalid image path');
  if(isVisualCode(path))return reply({data:visualData(path)});
  let bytes:Uint8Array;
  if(/^https:\/\//i.test(path)){
   const u=new URL(path);
   const allowed=u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&((u.hostname==='nova.elportaldelalumno.com'&&u.pathname.startsWith('/Datafiles/ImagesNova/'))||(u.hostname==='encrypted-tbn0.gstatic.com'&&u.pathname==='/images'));
   if(!allowed)return reply({error:'External image host or path not approved: '+u.hostname},400);
   try{
    const response=await fetch(u.href,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{Accept:'image/jpeg,image/png,image/webp'}});
    if(!response.ok)return reply({error:'External image server returned HTTP '+response.status},400);
    const limit=5242880;
    if(Number(response.headers.get('content-length')||0)>limit){await response.body?.cancel();return reply({error:'External image exceeds 5 MB'},400);}
    if(!response.body)return reply({error:'External image response empty'},400);
    const reader=response.body.getReader();const chunks:Uint8Array[]=[];let total=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>limit){await reader.cancel();return reply({error:'External image exceeds 5 MB'},400);}chunks.push(value);}}finally{reader.releaseLock();}
    bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
   }catch{return reply({error:'External image server unreachable or redirect blocked: '+u.hostname},400);}
  }else{
   requireValue(!path.includes('://'),'Invalid private image path');
   const blob=checked(await admin.storage.from('alnoor-learning').download(path));
   requireValue(blob&&blob.size>0&&blob.size<=5242880,'Invalid image size');
   bytes=new Uint8Array(await blob.arrayBuffer());
  }
  requireValue(bytes.length>0,'Empty image');
  const mime=bytes[0]===255&&bytes[1]===216&&bytes[2]===255?'image/jpeg':bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71?'image/png':String.fromCharCode(...bytes.subarray(0,4))==='RIFF'&&String.fromCharCode(...bytes.subarray(8,12))==='WEBP'?'image/webp':'';
  requireValue(mime,'Unsupported image');
  let binary='';for(let k=0;k<bytes.length;k+=8192)binary+=String.fromCharCode(...bytes.subarray(k,k+8192));
  return reply({data:'data:'+mime+';base64,'+btoa(binary)});
 }
 if(b.action==='editor-upload'){
  if(b.visual!==undefined){const v=decodeVisual(b.visual);return reply({path:v.path,url:visualData(v.path)});}
  requireValue(typeof b.image==='string'&&b.image.length<=2800000&&/^[A-Za-z0-9+/]+={0,2}$/.test(b.image),'Invalid image');
  const bytes=Uint8Array.from(atob(b.image),x=>x.charCodeAt(0));
  const format=b.format??'jpeg';requireValue(format==='jpeg'||format==='webp','Unsupported format');
  const jpeg=bytes.length>=4&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes[bytes.length-2]===255&&bytes[bytes.length-1]===217;
  const webp=bytes.length>=16&&String.fromCharCode(...bytes.subarray(0,4))==='RIFF'&&String.fromCharCode(...bytes.subarray(8,12))==='WEBP'&&new DataView(bytes.buffer).getUint32(4,true)===bytes.length-8&&['VP8 ','VP8L','VP8X'].includes(String.fromCharCode(...bytes.subarray(12,16)));
  requireValue(bytes.length<=2097152&&(format==='jpeg'?jpeg:webp),'Invalid image format or size');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');
  const path=b.format===undefined?`editor/${user.id}/${crypto.randomUUID()}.jpg`:`editor/${user.id}/${hash}.${format==='jpeg'?'jpg':'webp'}`;
  checked(await admin.storage.from('alnoor-learning').upload(path,bytes,{contentType:format==='jpeg'?'image/jpeg':'image/webp',upsert:b.format!==undefined}));
  return reply({path,url:(await images([path]))[0]});
 }
 if(b.action==='video-confirm'){
  const t=await get('tests',b.test),i=b.index,l=b.language;
  requireValue(Number.isInteger(i)&&i>=0&&i<t.questions.length&&videoKeys.includes(l),'Invalid question or language');
  if(b.revision!==t.revision)return reply({error:'This test was edited elsewhere. Reload before saving.'},409);
  const current=t.questions[i];requireValue(videoAvailable(current,l),'Question unavailable in this language');
  requireValue(typeof b.url==='string'&&b.url.length<=2048,'Invalid video URL');const url=b.url.trim();
  requireValue(!url||dedicated(url),'Enter an HTTP or HTTPS link');
  const field='youtube_'+l;if((current[field]??'')===url)return reply({ok:true,revision:t.revision});
  const qs=t.questions.slice();qs[i]={...current,[field]:url};
  const updated=await table('tests').update({questions:qs,edited_by:user.id}).eq('id',t.id).eq('revision',b.revision).select('revision').maybeSingle();
  if(updated.error)throw updated.error;if(!updated.data)return reply({error:'Concurrent edit detected. Reload before saving.'},409);
  return reply({ok:true,revision:updated.data.revision});
 }
 if(['editor-load','editor-save','editor-restore'].includes(b.action)){
  const t=await get('tests',b.test);const i=b.index;
  requireValue(Number.isInteger(i)&&i>=0&&i<t.questions.length,'Invalid question');
  const current=t.questions[i];
  if(b.action==='editor-load'){
   // The toolbar must record the current saved lesson, not a materially different archived question.
   if(b.attempt!==undefined){const a=await get('attempts',b.attempt);requireValue(a.user_id===user.id&&a.test_id===t.id,'Attempt denied');const revision=a.test_revision??1;if(b.edited!==true&&revision!==(t.revision??1)){const old=checked(await table('test_revisions').select('questions').eq('test_id',t.id).eq('revision',revision).single());if(!old.questions[i]||!sameLesson(old.questions[i],current))return reply({error:'Question content has changed. Open the latest MCQ Editor to create its video.'},409);}}
   const history=checked(await table('test_revisions').select('revision,archived_at').eq('test_id',t.id).order('revision',{ascending:false}).limit(100));
   const s=await get('sections',t.section_id);
   return reply({test:{id:t.id,name:t.name,course:s.course_id,section:t.section_id,total:t.questions.length,revision:t.revision},question:current,previews:{imgs:await images(current.imgs),refs:await images(current.refs),learning_imgs:await images(current.learning_imgs)},history,videoProgress:progress(t.questions)});
  }
  if(b.revision!==t.revision)return reply({error:'This test was edited elsewhere. Reload before saving.'},409);
  let next:any;
  if(b.action==='editor-restore'){
   requireValue(Number.isInteger(b.restore)&&b.restore>0&&b.restore<t.revision,'Invalid revision');
   const old=checked(await table('test_revisions').select('questions').eq('test_id',t.id).eq('revision',b.restore).single());
   requireValue(!!old.questions[i],'Question unavailable in that revision');next=old.questions[i];
  }else{
   const v=b.question;requireValue(v&&typeof v==='object','Invalid question');
   const str=(x:any,n:number)=>{requireValue(typeof x==='string'&&x.length<=n,'Invalid text length');return x.trim();};
   const es=str(v.es,12000),en=str(v.en,12000);requireValue(es||en,'Question text required');
   requireValue(Array.isArray(v.opts)&&v.opts.length>=2&&v.opts.length<=26,'2–26 options required');
   const opts=v.opts.map((o:any)=>{requireValue(Array.isArray(o)&&o.length===2,'Invalid option');const pair=[str(o[0],6000),str(o[1],6000)];requireValue((!es||pair[0])&&(!en||pair[1])&&(es||!pair[0])&&(en||!pair[1]),'Complete every option in each question language');return pair;});
   requireValue(Number.isInteger(v.correct)&&v.correct>=0&&v.correct<opts.length,'Select correct answer');
   const paths=(list:any,old:string[]=[])=>{requireValue(Array.isArray(list)&&list.length<=Math.max(20,old.length),'Invalid images');return list.map((x:any)=>{if(isVisualCode(x)){const v=decodeVisual(x);requireValue(v.path===x,'Non-canonical visual');return x;}requireValue(typeof x==='string'&&(old.includes(x)||(x.startsWith(`editor/${user.id}/`)&&/^(?:[0-9a-f-]{36}\.jpg|[0-9a-f]{64}\.(?:jpg|webp))$/.test(x.split('/').pop()))),'Invalid image path');return x;});};
   const youtube_url=str(v.youtube_url??current.youtube_url??'',2048);requireValue(!youtube_url||validYoutube(youtube_url),'Enter a valid HTTPS YouTube video URL');
    const learningImgs=v.learning_imgs===undefined?current.learning_imgs:paths(v.learning_imgs,current.learning_imgs);
    if(v.learning_imgs!==undefined)requireValue(learningImgs.length<=Math.max(5,current.learning_imgs?.length??0),'Up to five learning images per question');
    next={es,en,opts,correct:v.correct,imgs:paths(v.imgs,current.imgs),refs:paths(v.refs,current.refs),...(learningImgs?.length?{learning_imgs:learningImgs}:{}),feedback_text:str(v.feedback_text??'',20000),...(youtube_url?{youtube_url}:{}),...videoFields(current,{en:true,es:true})};
    // Keep reviewed teaching material only if its source lesson is unchanged. Older versions retain it.
    if(!sameLesson(current,next)&&next.learning_imgs?.length)requireValue(b.visual_review===true,'Review learning images against the updated lesson before saving');
    if(current.teaching&&sameLesson(current,next))next.teaching=current.teaching;
  }
  const qs=t.questions.slice();qs[i]=next;
  const has=languages(qs,{es:true,en:true});requireValue(has.es||has.en,'All questions must share at least one complete language');
  // Preserve existing test-wide languages: changing one question must not silently disable a language.
  const before=languages(t.questions,{es:true,en:true});requireValue((!before.es||has.es)&&(!before.en||has.en),'Cannot remove a test language by editing one question');
  const updated=await table('tests').update({questions:qs,edited_by:user.id}).eq('id',t.id).eq('revision',b.revision).select('revision').maybeSingle();
  if(updated.error)throw updated.error;if(!updated.data)return reply({error:'Concurrent edit detected. Reload before saving.'},409);
  return reply({ok:true,revision:updated.data.revision});
 }

 if(b.action==='enrollment-settings')return reply({courses:checked(await table('courses').select('id,name,code,active,dgt_language_policy').eq('active',true).order('name')),settings:checked(await table('settings').select('*').single())});
 if(b.action==='enrollment-settings-save'){
  requireValue(typeof b.auto_block==='boolean'&&typeof b.expiry_enabled==='boolean'&&Number.isInteger(b.inactivity_days)&&b.inactivity_days>=1&&b.inactivity_days<=365,'Invalid settings');
  checked(await table('settings').update({auto_block:b.auto_block,expiry_enabled:b.expiry_enabled,inactivity_days:b.inactivity_days}).eq('id',true));return reply({ok:true});
 }
 if(b.action==='student-learning-restore'){
  const sid=id(b.student);const student=checked(await admin.from('chat_profiles').select('role').eq('id',sid).single());requireValue(student.role==='student','Student required');
  checked(await admin.rpc('learn_activity_check',{p_user:sid,p_touch:false}));
  checked(await table('student_policy').update({last_learning_at:new Date().toISOString(),suspended_at:null}).eq('user_id',sid));return reply({ok:true});
 }
 if(b.action==='student-courses'||b.action==='student-courses-save'){
  const sid=id(b.student);const student=checked(await admin.from('chat_profiles').select('role').eq('id',sid).single());requireValue(student.role==='student','Student required');
  const courses=checked(await table('courses').select('id,name,code,active,dgt_language_policy').order('name'));
  const direct=checked(await table('access').select('*').eq('user_id',sid));
  const memberships=checked(await admin.from('chat_memberships').select('class_id,chat_classes!inner(archived)').eq('user_id',sid).eq('chat_classes.archived',false));
  const groups=memberships.length?checked(await table('groups').select('course_id,en,es').in('class_id',memberships.map((m:any)=>m.class_id))):[];
  const studentPolicy=checked(await admin.rpc('learn_activity_check',{p_user:sid,p_touch:false}));
  const dgt=await dgtRuntime(sid);
  const snapshot=()=>courses.map((course:any)=>{const a=direct.find((x:any)=>x.course_id===course.id);const g=groups.filter((x:any)=>x.course_id===course.id);const en=a?!!a.en:g.some((x:any)=>x.en),es=a?!!a.es:g.some((x:any)=>x.es);const central=course.dgt_language_policy===true&&dgt.enforced;return {...course,enabled:!!course.active&&(a?!!a.enabled:true)&&(en||es),en:central?dgt.language==='en':en,es:central?dgt.language==='es':es,expires_on:a?.expires_on??null,effective_expiry:a?.expires_on??studentPolicy.default_expires_on??null,source:a?'Individual':(en||es?'Group':'Not assigned')};});
  if(b.action==='student-courses')return reply({courses:snapshot(),policy:{...studentPolicy,dgt_language:dgt.language,dgt_language_enforced:dgt.enforced}});
  requireValue(Array.isArray(b.changes)&&b.changes.length>0&&b.changes.length<=100,'Invalid course changes');
  const seen=new Set<string>();const rows=b.changes.map((change:any)=>{const cid=id(change.course);const course=courses.find((x:any)=>x.id===cid);requireValue(!!course&&!seen.has(cid),'Invalid or duplicate course');seen.add(cid);requireValue(typeof change.enabled==='boolean'&&typeof change.en==='boolean'&&typeof change.es==='boolean','Invalid permissions');const central=course.dgt_language_policy===true&&dgt.enforced;requireValue(!change.enabled||(course.active&&(central||change.en||change.es)),'Active course and language required');const old=direct.find((x:any)=>x.course_id===cid);return {user_id:sid,course_id:cid,enabled:change.enabled,en:central?dgt.language==='en':change.en,es:central?dgt.language==='es':change.es,last_activity:old?.last_activity??new Date().toISOString(),expires_on:change.expires_on===undefined?old?.expires_on??null:(change.expires_on===null||validDate(change.expires_on)?change.expires_on:(()=>{throw new Error('Invalid expiry date')})())};});
  checked(await table('access').upsert(rows,{onConflict:'user_id,course_id'}));return reply({ok:true});
 }
 if(b.action==='student-search'){
  const cid=id(b.course);await get('courses',cid);
  requireValue(b.search===undefined||typeof b.search==='string','Invalid search');
  const search=(b.search??'').trim();requireValue(search.length<=150,'Search too long');
  const requested=Number.isSafeInteger(b.page)?Math.max(0,b.page):0;
  // PostgREST treats * as a wildcard alias; names cannot be searched with that alias.
  if(search.includes('*'))return reply({students:[],access:[],total:0,page:0});
  const pattern='%'+search.replace(/[\\%_]/g,(c:string)=>'\\'+c)+'%';
  const query=()=>{let q=admin.from('chat_profiles').select('id,display_name,active',{count:'exact'}).eq('role','student');if(search)q=q.ilike('display_name',pattern);return q.order('display_name').order('id');};
  const first=await query().range(0,0);checked(first);const total=first.count??0;
  const page=Math.min(requested,Math.max(0,Math.ceil(total/25)-1));
  const students=total?checked(await query().range(page*25,page*25+24)):[];
  const access=students.length?checked(await table('access').select('user_id,course_id,last_activity').eq('course_id',cid).in('user_id',students.map((x:any)=>x.id))):[];
  return reply({students,access,total,page});
 }
 if(b.action==='admin'){
  const page=Math.max(0,Math.min(10000,Number(b.page)||0));return reply({courses:checked(await table('courses').select('*').order('name')),sections:checked(await table('sections').select('*')),students:checked(await admin.from('chat_profiles').select('id,display_name,active').eq('role','student').order('display_name').range(page*25,page*25+24)),classes:checked(await admin.from('chat_classes').select('id,name,archived').eq('archived',false)),access:checked(await table('access').select('*').range(0,999)),groups:checked(await table('groups').select('*')),settings:checked(await table('settings').select('*').single()),owner:checked(await admin.rpc('chat_owner_id'))===user.id});
 }
 if(['test-history-preview','test-history-clear'].includes(b.action)){
  await owner();
  requireValue(Array.isArray(b.tests)&&b.tests.length>=1&&b.tests.length<=100,'Select 1–100 tests');
  const clearing=b.action==='test-history-clear';
  if(clearing)requireValue(b.confirm==='DELETE'&&Number.isSafeInteger(b.expected)&&b.expected>=0,'Confirm deletion and preview first');
  const rpc=await admin.rpc('learn_clear_test_history',{p_course:id(b.course),p_ids:b.tests.map(id),p_expected:clearing?b.expected:null});
  if(rpc.error){console.error('Test history error',rpc.error.code,rpc.error.message);const allowed=['Unpublish selected tests before clearing history','An unfinished active exam exists. Finish it before clearing history','Attempt count changed. Preview again','Selected tests do not belong to this course or contain duplicates'];return reply({error:allowed.includes(rpc.error.message)?rpc.error.message:'History operation failed. Check SQL migration and function deployment.'},400);}
  return reply(rpc.data);
 }
 if(b.action==='test-delete'){
  await owner();
  requireValue(b.confirm==='DELETE'&&Array.isArray(b.tests)&&b.tests.length>=1&&b.tests.length<=100,'Confirm deletion and select 1–100 tests');
  const rpc=await admin.rpc('learn_delete_tests',{p_course:id(b.course),p_ids:b.tests.map(id)});
  if(rpc.error){console.error('Test deletion error',rpc.error.code,rpc.error.message);const allowed=['Invalid test selection','Selected tests do not belong to this course or contain duplicates','Unpublish selected tests before deleting','Clear attempt history before deleting selected tests'];return reply({error:allowed.includes(rpc.error.message)?rpc.error.message:'Test deletion failed. Check SQL migration and function logs.'},400);}
  return reply(rpc.data);
 }
 if(b.action==='library-batch'){
  requireValue(Array.isArray(b.tests)&&b.tests.length>=1&&b.tests.length<=100,'Select 1–100 tests');
  requireValue(['publish','unpublish','move','copy','share'].includes(b.operation),'Invalid operation');
  const rpc=await admin.rpc('learn_library_batch',{p_source:id(b.course),p_ids:b.tests.map(id),p_operation:b.operation,p_destination:['move','copy','share'].includes(b.operation)?id(b.destination):null});
  if(rpc.error){
   console.error('Library batch database error',rpc.error.code,rpc.error.message,rpc.error.details);
   const code=String(rpc.error.code||'UNKNOWN');
   const hints:Record<string,string>={'PGRST202':'Library database function not available. Check smart-library SQL migration and schema cache.','42883':'Required database function is missing. Check smart-library SQL migration.','42501':'Database permission denied. Check service_role execute grant.','42703':'Database column missing. Check migration and schema.','23502':'A required database field is missing. Administrator must check function and table schema.','23503':'Related database record is missing. Check source and destination.','23505':'Destination already contains a conflicting test.'};
   return reply({error:(hints[code]||'Library database operation failed. Administrator must check the Learning function logs.')+' (Code: '+code+')'},400);
  }
  const result=rpc.data;
  if(!result||typeof result.ok!=='boolean')return reply({error:'Unexpected library database response. Check the installed SQL function.'},400);
  return reply(result,result.ok?200:400);
 }
 if(b.action==='course-delete-empty'){
  await owner();requireValue(b.confirm==='DELETE','Confirm deletion');
  const r=await admin.rpc('learn_delete_empty_course',{p_course:id(b.course)});
  if(r.error){const allowed=['Archive the course first','Course has related records; deletion blocked'];return reply({error:allowed.includes(r.error.message)?r.error.message:'Empty course deletion failed. Check migration and function logs.'},400);}
  return reply(r.data);
 }
 if(b.action==='course-create'){const name=text(b.name),code=text(b.code).toUpperCase();requireValue(b.dgt_language_policy===undefined||typeof b.dgt_language_policy==='boolean','Invalid DGT policy');const marked=b.dgt_language_policy??(/^(DGT|DRV)(?:-|$)/i.test(code)||/^DGT(?:[ -]|$)/i.test(name));checked(await table('courses').insert({name,code,dgt_language_policy:marked}));}
 else if(b.action==='course-edit')checked(await table('courses').update({name:text(b.name),active:b.active===true}).eq('id',id(b.course)));
 else if(b.action==='section-create')checked(await table('sections').insert({course_id:id(b.course),name:text(b.name)}));
 else if(b.action==='access'){
  const student=checked(await admin.from('chat_profiles').select('role').eq('id',id(b.student)).single());requireValue(student.role==='student','Student required');
  const targetCourse=await get('courses',b.course);const dgt=targetCourse.dgt_language_policy?await dgtRuntime(b.student):null;
  checked(await table('access').upsert({user_id:b.student,course_id:id(b.course),enabled:b.enabled===true,en:dgt?.enforced?dgt.language==='en':b.en===true,es:dgt?.enforced?dgt.language==='es':b.es===true,last_activity:new Date().toISOString()}));
 }else if(b.action==='group'){
  if(b.enabled===false)checked(await table('groups').delete().eq('class_id',id(b.class)).eq('course_id',id(b.course)));else {const c=await get('courses',b.course);const central=c.dgt_language_policy===true&&(await dgtRuntime(user.id)).enforced;checked(await table('groups').upsert({class_id:id(b.class),course_id:id(b.course),en:central||b.en===true,es:central||b.es===true}));}
 }else if(b.action==='test-rename')checked(await table('tests').update({name:text(b.name)}).eq('id',id(b.test)));
 else if(b.action==='publish')checked(await table('tests').update({published:b.published===true}).eq('id',id(b.test)));
 else if(['cleanup','cleanup-preview'].includes(b.action)){
  await owner();requireValue(typeof b.before==='string'&&Number.isFinite(Date.parse(b.before)),'Invalid cutoff');let query=b.action==='cleanup-preview'?table('attempts').select('id',{count:'exact',head:true}):table('attempts').delete({count:'exact'});query=query.lt('finished_at',b.before);if(b.student)query=query.eq('user_id',id(b.student));if(b.course){const sections=checked(await table('sections').select('id').eq('course_id',id(b.course)));const ids=sections.length?checked(await table('tests').select('id').in('section_id',sections.map((x:any)=>x.id))):[];if(!ids.length)return reply({deleted:0});query=query.in('test_id',ids.map((x:any)=>x.id));}if(b.action==='cleanup'&&b.confirm!=='DELETE')return reply({error:'Type DELETE to confirm'},400);const r=await query;if(r.error)throw r.error;return reply({deleted:r.count});
 }else if(b.action==='history'){
  let query=table('attempts').select('id,user_id,test_id,score,total,passed,seconds,finished_at').not('finished_at','is',null).order('finished_at',{ascending:false}).limit(1000);if(b.student)query=query.eq('user_id',id(b.student));if(b.course){const sections=checked(await table('sections').select('id').eq('course_id',id(b.course)));const ids=sections.length?checked(await table('tests').select('id').in('section_id',sections.map((x:any)=>x.id))):[];if(!ids.length)return reply({rows:[]});query=query.in('test_id',ids.map((x:any)=>x.id));}return reply({rows:checked(await query)});
 }else throw new Error('Unknown action');
 return reply({ok:true});
 }catch(e){if(e instanceof Error&&['Course access expired','Inactivity suspension'].includes(e.message))return reply({error:e.message+'. Contact the academy.'},403);console.error(String(e));return reply({error:'Operation denied or failed. Check permissions and inputs.'},400);}
});
