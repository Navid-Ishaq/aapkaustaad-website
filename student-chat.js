import {smartNotice} from './smart-dialog.js?v=4188';
import {secureAuthOptions,studentSecurity} from './student-security.js';
let security;
import {communicationTools} from './student-chat-communication.js?v=4.9.4';
let communication;
import {saveNavigation,readNavigation,clearNavigation} from './student-chat-navigation-restore.js?v=4.8.5';
import {enrollmentTools} from './student-chat-enrollment.js?v=4187b';
let enrollment;
import {setupChatView} from './student-chat-view.js?v=4.9.6';
import { setupComposer, firstLink } from './student-chat-composer.js';
import { createLinkPreviews } from './student-chat-links.js';
let linkPreviews;
import { setupAdminNavigation } from './student-chat-navigation.js?v=3.2';
import { createMediaTools } from './student-chat-media.js';
let mediaTools;
import { createAdminTools } from './student-chat-admin.js?v=4195pricing1';
let adminTools;
import { chatConfig } from './student-chat-config.js';
const $=id=>document.getElementById(id);
const startupTimings=[];
async function timed(label,fn){const start=performance.now();try{return await fn();}finally{startupTimings.push({stage:label,ms:Math.round(performance.now()-start)});}}
let db,profile,classes=[],current=null,channel=null,replyTo=null,messages=new Map(),epoch=0,accessBusy=false;
const status=(text,error=false)=>{$('status').textContent=text;$('status').classList.toggle('sc-error',error);};
const check=r=>{if(r.error)throw r.error;return r.data;};
const element=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const button=(text,fn,cls)=>{const b=element('button',text,cls);b.type='button';b.onclick=()=>run(b,fn);return b;};
async function run(control,fn){if(control?.disabled)return;const feedback=control?.closest('#student-form')?$('enrollment-error'):null;if(feedback)feedback.textContent='';if(control)control.disabled=true;try{await fn();}catch(e){const message=e.message||'Operation failed. Please try again.';if(feedback)feedback.textContent=message;status(message,true);}finally{if(control)control.disabled=false;}}
async function edge(name,body){const {data,error}=await db.functions.invoke(name,{body});if(error){let detail;try{detail=await error.context.json();}catch{}if(detail?.code==='session_check')await security.revalidate(true);throw new Error(detail?.error||'Secure operation failed. Check your login or deployment.');}if(data?.error)throw new Error(data.error);return data;}
async function clearChat(){linkPreviews?.clear();mediaTools?.clear();document.querySelector('.sc-layout').classList.remove('sc-chat-open');epoch++;current=null;replyTo=null;messages.clear();$('messages').replaceChildren();$('class-title').textContent='Choose a class';$('connection').textContent='';$('message-form').hidden=true;$('reply-preview').hidden=true;$('message-text').value='';$('message-text').style.height='44px';$('older').hidden=true;if(channel){const old=channel;channel=null;await db.removeChannel(old);}}
async function signedOut(){communication?.reset();clearNavigation(sessionStorage);adminTools?.reset();enrollment?.reset();profile=null;classes=[];await clearChat();$('class-list').replaceChildren();$('admin-classes').replaceChildren();$('admin-students').replaceChildren();$('student-classes').replaceChildren();$('workspace').hidden=true;$('admin-panel').hidden=true;$('password-panel').hidden=true;$('account-actions').hidden=true;$('login-panel').hidden=false;}
async function loadAccount(restore=false){const {data:{user},error}=await (restore?timed("Authentication",()=>db.auth.getUser()):db.auth.getUser());if(error||!user){await signedOut();status('Log in with your registered student or administrator account.');return;}
const profileQuery=()=>db.from('chat_profiles').select('*').eq('id',user.id).single();profile=check(await (restore?timed('Profile',profileQuery):profileQuery()));if(!profile?.active){await db.auth.signOut({scope:'local'});await signedOut();throw new Error('Your chat access is unavailable. Please contact your teacher.');}
$('login-panel').hidden=true;$('account-actions').hidden=false;$('password-panel').hidden=true;$('first-password').hidden=false;$('password-toggle').hidden=false;
$('workspace').hidden=false;$('welcome').textContent='Welcome, '+profile.display_name;$('admin-toggle').hidden=profile.role!=='admin';$('announcement-option').hidden=profile.role!=='admin';communication?.sync();const saved=restore?readNavigation(sessionStorage,profile.id):null;if(restore&&profile.role==='admin'){if(saved?.admin)$('admin-panel').hidden=false;const results=await Promise.allSettled([timed('Classes',loadClasses).then(()=>timed('Admin accounts',()=>loadAdmin(saved,true))),timed('Enrollment settings',()=>enrollment.load())]);const failed=results.find(r=>r.status==='rejected');if(failed)throw failed.reason;}else{await (restore?timed('Classes',loadClasses):loadClasses());if(profile.role==='admin')await loadAdmin(saved,restore);}status('You can change your password anytime from your account.');return saved;}
async function loadClasses(){classes=check(await db.from('chat_classes').select('*').order('created_at'));const list=$('class-list');list.replaceChildren();for(const c of classes.filter(x=>!x.archived)){const b=button(c.name,()=>selectClass(c,true));b.setAttribute('aria-label',c.name);b.setAttribute('aria-pressed',String(current?.id===c.id));list.append(b);}if(!list.children.length)list.append(element('p','No active classes assigned. Contact your teacher.','sc-muted'));if(current&&!classes.some(c=>c.id===current.id&&!c.archived)){await clearChat();status('Class access has changed.');}else if(current){const updated=classes.find(c=>c.id===current.id);if(Number(updated.history_revision||0)!==Number(current.history_revision||0)){await selectClass(updated);status('Class history updated.');}else{current=updated;$('class-title').textContent=updated.name;}}mediaTools?.sync();}
function appendLinkedText(parent,text){const pattern=/https?:\/\/[^\s<>]+/g;let start=0;for(const m of text.matchAll(pattern)){parent.append(document.createTextNode(text.slice(start,m.index)));let href=m[0].replace(/[),.!?;]+$/,'');try{const url=new URL(href);const a=element('a',href);a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';parent.append(a,document.createTextNode(m[0].slice(href.length)));}catch{parent.append(document.createTextNode(m[0]));}start=m.index+m[0].length;}parent.append(document.createTextNode(text.slice(start)));}
function paintMessages(){const area=$('messages'),nearEnd=area.scrollHeight-area.scrollTop-area.clientHeight<100;const sorted=[...messages.values()].sort((a,b)=>Number(a.id)-Number(b.id));for(const m of sorted){if([...area.children].some(n=>n.dataset.messageId===String(m.id)))continue;const row=element('article',undefined,'sc-message'+(m.author_id===profile?.id?' sc-own':'')+(m.announcement?' sc-announcement':''));row.dataset.messageId=String(m.id);row.dataset.day=new Date(m.created_at).toDateString();const meta=element('div',undefined,'sc-message-meta');meta.append(element('strong',m.author_name+(m.announcement?' · Teacher announcement':'')),document.createTextNode(' '),element('time',new Date(m.created_at).toLocaleString([], {hour:'2-digit',minute:'2-digit'}),'sc-muted'));meta.querySelector('time').title=new Date(m.created_at).toLocaleString();row.append(meta);const bubble=element('div',undefined,'sc-bubble');if(m.reply_to||m.reply_deleted){const parent=messages.get(String(m.reply_to));bubble.append(element('div',m.reply_deleted?'Original message deleted':parent?parent.author_name+': '+parent.body.slice(0,160):'Reply to an earlier message','sc-reply-quote'));}appendLinkedText(bubble,m.body);const link=firstLink(m.body);if(link)bubble.append(linkPreviews.render(link));if(m.attachments?.length)bubble.append(mediaTools.render(m));row.append(bubble,button('Reply',()=>{replyTo=m.id;$('reply-preview').hidden=false;$('reply-label').textContent='Replying to '+m.author_name+': '+m.body.slice(0,100);$('message-text').focus();},'sc-reply'));area.insertBefore(row,[...area.children].find(n=>Number(n.dataset.messageId)>Number(m.id))||null);}area.querySelectorAll('.sc-day-marker').forEach(n=>n.remove());let day='';for(const row of area.querySelectorAll('.sc-message')){if(row.dataset.day!==day){day=row.dataset.day;const marker=element('div',day===new Date().toDateString()?'Today':day,'sc-day-marker');area.insertBefore(marker,row);}}if(nearEnd)area.scrollTop=area.scrollHeight;}
async function history(older=false){if(!current)return;const cid=current.id,ticket=epoch;let query=db.from('chat_messages').select('*').eq('class_id',cid).order('id',{ascending:false}).limit(50);if(older&&messages.size){const oldest=[...messages.values()].reduce((a,b)=>Number(a.id)<Number(b.id)?a:b);query=query.lt('id',oldest.id);}const rows=check(await query);if(ticket!==epoch||current?.id!==cid)return;rows.forEach(m=>messages.set(String(m.id),m));$('older').hidden=rows.length<50;paintMessages();}
let chatView;
async function selectClass(c,focusConversation=false){await clearChat();current=c;const ticket=epoch;$('class-title').textContent=c.name;$('message-form').hidden=false;document.querySelector('.sc-layout').classList.add('sc-chat-open');if(focusConversation){$('admin-panel').hidden=true;requestAnimationFrame(()=>{window.scrollTo({top:0,behavior:'instant'});chatView?.fit();chatView?.focusMessage();});}$('connection').textContent='Connecting…';await loadClasses();if(ticket!==epoch)return;channel=db.channel('class:'+c.id+':'+ticket).on('postgres_changes',{event:'INSERT',schema:'public',table:'chat_messages',filter:'class_id=eq.'+c.id},payload=>{if(ticket!==epoch)return;messages.set(String(payload.new.id),payload.new);paintMessages();}).subscribe(s=>{if(ticket!==epoch)return;$('connection').textContent=s==='SUBSCRIBED'?'Live':s==='CHANNEL_ERROR'||s==='TIMED_OUT'?'Reconnecting…':'Connecting…';if(s==='SUBSCRIBED')run(null,()=>history());});await history();}
async function loadAdmin(saved=null,startup=false){if(profile?.role!=='admin')return;if(!adminTools)adminTools=createAdminTools({db,edge,getClasses:()=>classes,status,element,button});if(saved?.admin)adminTools.setPages(saved.studentPage,saved.teacherPage);if(startup){await adminTools.load();}else{await adminTools.load();await enrollment.load();}}
async function refreshAdmin(){await loadClasses();await loadAdmin();}
function bindForm(id,fn){$(id).onsubmit=e=>{e.preventDefault();run(e.submitter||$(id).querySelector('button[type=submit]')||$(id).querySelector('button'),fn);};}
async function init(){const startupStart=performance.now();try{const {createClient}=await timed('Supabase module',()=>import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/+esm'));db=createClient(chatConfig.url,chatConfig.publishableKey,{auth:secureAuthOptions()});
security=studentSecurity(db,message=>smartNotice(message,{title:'AL-NOOR account security',kind:'policy'}));
linkPreviews=createLinkPreviews({edge,getClass:()=>current});
setupComposer({hasMedia:()=>mediaTools?.hasMedia(),isRecording:()=>mediaTools?.isRecording()});
$('class-back').onclick=()=>{document.querySelector('.sc-layout').classList.remove('sc-chat-open');$('class-list').querySelector('button')?.focus();};
mediaTools=createMediaTools({db,getState:()=>({current,profile}),edge,status});
bindForm('login-form',async()=>{const login=check(await db.auth.signInWithPassword({email:$('login-email').value.trim(),password:$('login-password').value}));$('login-password').value='';await security.authorize(login.session,true);await loadAccount();});
bindForm('password-form',async()=>{if($('new-password').value!==$('confirm-password').value)throw new Error('Passwords do not match.');await edge('chat-password',{current_password:$('current-password').value,password:$('new-password').value});$('password-form').reset();await loadAccount();$('password-panel').hidden=true;status('Password changed.');});
bindForm('message-form',async()=>{if(!current)throw new Error('Choose a class.');const cid=current.id,ticket=epoch;if(mediaTools.isRecording())throw new Error('Please stop your recording before sending.');const m=mediaTools.hasMedia()?await mediaTools.send({body:$('message-text').value,reply:replyTo,announcement:profile.role==='admin'&&$('announcement').checked}):check(await db.rpc('chat_send_message',{p_class_id:cid,p_body:$('message-text').value,p_reply_to:replyTo,p_announcement:profile.role==='admin'&&$('announcement').checked}));if(ticket!==epoch)return;messages.set(String(m.id),m);$('message-text').value='';$('message-text').dispatchEvent(new Event('input'));replyTo=null;$('reply-preview').hidden=true;$('announcement').checked=false;paintMessages();status('');});
bindForm('class-form',async()=>{await edge('chat-admin',{action:'create-class',name:$('class-name').value});$('class-form').reset();await refreshAdmin();status('Class created.');});
enrollment=enrollmentTools({edge,status,element});
communication=communicationTools({edge,getProfile:()=>profile,getClasses:()=>classes});
bindForm('student-form',async()=>{const class_ids=[...$('student-classes').querySelectorAll('input:checked')].map(x=>x.value);const name=$('student-name').value.trim(),email=$('student-email').value.trim(),password=$('student-password').value;const details=enrollment.values();if(!class_ids.length&&!details.courses.length)throw Error('Choose at least one class or learning course.');const open=$('enrollment-open-gmail').checked;let popup=null;let result;try{result=await edge('chat-admin',{action:'create-student',name,email,password,class_ids,enrollment:details});}catch(e){popup?.close();throw e;}if(profile?.role!=='admin'){popup?.close();return;}$('student-form').reset();enrollment.update();if(open)enrollment.welcome({name,email,password,data:result.data,popup});status('Student account created. No email sent.');try{await loadAdmin();}catch(e){status('Account created successfully. Refresh administration to update the list: '+e.message,true);}});
$('logout').onclick=()=>run($('logout'),async()=>{await clearChat();await security.logout();await signedOut();status('Logged out.');});$('password-toggle').onclick=()=>{$('password-panel').hidden=!$('password-panel').hidden;};$('admin-toggle').onclick=()=>{$('admin-panel').hidden=!$('admin-panel').hidden;};$('cancel-reply').onclick=()=>{replyTo=null;$('reply-preview').hidden=true;};$('older').onclick=()=>run($('older'),()=>history(true));
db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')setTimeout(()=>run(null,signedOut),0);});
setupAdminNavigation(()=>profile);chatView=setupChatView();
const {data:{session}}=await db.auth.getSession();
if(session)await security.authorize(session);
const saved=await loadAccount(true);
if(profile){
 if(saved){
  const c=classes.find(x=>x.id===saved.classId&&!x.archived);
  if(c)await timed('Conversation',()=>selectClass(c));
  if(profile.role==='admin'&&saved.admin){
   $('admin-panel').hidden=false;
   if(!$('owner-panel').hidden)$('history-cleanup').open=saved.cleanup===true;
  }
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  window.scrollTo({top:saved.admin&&profile.role==='admin'?saved.scroll:0,behavior:'instant'});
 }
}
window.addEventListener('pagehide',()=>{
 if(!profile)return;
 const pages=adminTools?.getPages()||{};
 saveNavigation(sessionStorage,profile.id,{...pages,admin:profile.role==='admin'&&!$('admin-panel').hidden,classId:current?.id,scroll:window.scrollY,cleanup:$('history-cleanup').open});
});
setInterval(async()=>{if(!profile||document.hidden||accessBusy)return;accessBusy=true;try{const p=check(await db.from('chat_profiles').select('*').eq('id',profile.id).single());if(!p?.active){await signedOut();await db.auth.signOut({scope:'local'});status('Your access has been revoked. Please contact your teacher.',true);return;}profile=p;communication?.sync();await loadClasses();}catch(e){if(e.code==='PGRST116'||e.status===401){await security.revalidate(true);await signedOut();await db.auth.signOut({scope:'local'});status('Your account is unavailable. Please contact your teacher.',true);}else{await clearChat();status('Unable to verify access. Reconnect or log in again.',true);}}finally{accessBusy=false;}},300000);
window.addEventListener('chat:refresh-admin',()=>run(null,refreshAdmin));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&profile)run(null,async()=>{await security.revalidate();await loadClasses();});});
}catch(e){status('Student Chat could not load: '+(e.message||'Please try again later.'),true);}finally{document.documentElement.classList.remove('sc-restoring-navigation');requestAnimationFrame(()=>{chatView?.fit();chatView?.focusMessage();});console.table([...startupTimings,{stage:'Total initialization',ms:Math.round(performance.now()-startupStart)}]);}}
init();

