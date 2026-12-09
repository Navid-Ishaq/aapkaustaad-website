import {mountMcqListening,stopMcqListening} from './mcq-listening.js?v=3';
import {openMcqCinema,closeMcqCinema} from './mcq-cinema.js?v=4200-answer-touch';
import {smartConfirm,smartNotice,smartPrompt,smartDelete} from '../smart-dialog.js?v=4188';
import {mountTeachingModes,teachingModes} from './teaching-modes.js?v=4195-vocabno1';
import {openQuestionFlashcards,closeQuestionFlashcards} from './question-flashcards.js?v=41942';
import {mayTeach,correctIndex,buildClassChrome} from './live-class.js?v=4197-cinema-k';
import {openAskAI,openDescription,openTeachingReference} from './smart-teaching.js?v=4195-vocabno1';
import {mountRoadmap} from './visual-roadmap.js?v=414';
import {mountCourseCreator} from './course-creator.js?v=4187c';
let pendingCourseCode=null;
import {mountLibraryTools} from './library-tools.js?v=4188';
import {downloadQuestionJpg, sameVisibleQuestion} from './question-snapshot.js?v=41931';
import {openExportManager} from './export-manager.js?v=41931';
import {openMcqEditor} from './mcq-editor.js?v=4195-vocabno1';
import {brandVisualImage,decorateVisualImage,learningImageGallery,closeVisualViewer} from './visual-studio.js?v=41942';
import {studentVideoLinks,studioButtons,openTeachingStudio,questionToolbox} from './video-studio.js?v=4195-vocabno1';
import {coursePicker} from './course-picker.js?v=4188';
import {chatConfig} from '../student-chat-config.js';
import {secureAuthOptions,studentSecurity} from '../student-security.js';
import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/+esm';
const db=createClient(chatConfig.url,chatConfig.publishableKey,{auth:secureAuthOptions()});
const security=studentSecurity(db,message=>learningAlert(message));
const $=id=>document.getElementById(id),view=$('view');let account,course,library,attempt,timer,epoch=0,busy=false;
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x};
const button=(text,fn,cls)=>{const x=el('button',text,cls);x.onclick=()=>run(fn);return x};
const add=(p,...xs)=>{p.append(...xs);return p};const check=(text,value,fn)=>{const x=el('input');x.type='checkbox';x.checked=value;x.onchange=()=>run(()=>fn(x.checked));return add(el('label'),x,document.createTextNode(text))};
const select=(items,value)=>{const x=el('select');for(const [v,n] of items){const o=el('option',n);o.value=v;x.append(o)}x.value=value??items[0]?.[0]??'';return x};
async function api(action,extra={}){const {data:{session}}=await db.auth.getSession();if(!session)throw Error('Sign in required');const r=await fetch(chatConfig.url+'/functions/v1/learning',{method:'POST',headers:{apikey:chatConfig.publishableKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,...extra})});const j=await r.json();if(!r.ok){if(j.code==='session_check')await security.revalidate(true);throw Error(j.error||'Access unavailable');}return j}
function learningAlert(message){
 const d=document.getElementById('learning-alert');
 d.querySelector('.learning-alert-message').textContent=String(message||'Operation failed.');
 if(!d.open)d.showModal();
}
async function run(fn){if(busy)return;busy=true;$('status').classList.remove('course-success');$('status').textContent='';try{await fn()}catch(e){learningAlert(e.message)}finally{busy=false}}
function clear(keepWorkspaceFullscreen=false){stopMcqListening();closeMcqCinema();closeVisualViewer();closeCourseSwitcher();closeQuestionFlashcards();clearLiveClass(attempt);clearWorkspace(attempt,keepWorkspaceFullscreen);closeTestDialog();view.classList.remove('test-active-view');forgetResume();epoch++;clearInterval(timer);attempt=null;view.replaceChildren()}
// Keep only navigation preferences and the attempt identifier in tab storage.
const resumeKey='alnoor-learning-resume-v1';
let resumeUser=null;
const adminViewKey='alnoor-learning-admin-view-v1';
function rememberAdmin(){try{if(resumeUser)sessionStorage.setItem(adminViewKey,JSON.stringify({user:resumeUser,course:adminCourse}));}catch{}}
function forgetAdmin(){try{sessionStorage.removeItem(adminViewKey)}catch{}}
function readAdmin(){try{return JSON.parse(sessionStorage.getItem(adminViewKey)||'null')}catch{return null}}
function closeTestDialog(){const d=document.getElementById('alnoor-test-confirm');if(d){if(d.open)d.close();d.remove();}}
function testDialog(title,message,action,label,summary=false){
 closeTestDialog();const a=attempt;if(!a)return;
 const d=el('dialog',undefined,'test-confirm');d.id='alnoor-test-confirm';d.setAttribute('aria-labelledby','test-confirm-title');
 const heading=el('h2',title);heading.id='test-confirm-title';d.append(el('p','AL-NOOR · Learning Platform','test-dialog-brand'),heading,el('p',message));
 if(summary){const total=a.questions.length,answered=a.questions.reduce((n,_,i)=>n+Number(Number.isInteger(a.answers[i])),0),left=total-answered;
 const stats=el('div',undefined,'test-summary-stats');for(const [name,value] of [['Total',total],['Answered',answered],['Unanswered',left]])stats.append(add(el('div'),el('strong',String(value)),el('span',name)));d.append(stats);
 const grid=el('div',undefined,'test-summary-grid');a.questions.forEach((_,i)=>{const done=Number.isInteger(a.answers[i]);const b=button(String(i+1),async()=>{closeTestDialog();if(attempt===a)await showQuestion(i);},done?'answered':'test-unanswered');b.setAttribute('aria-label','Question '+(i+1)+(done?', answered':', unanswered'));grid.append(b)});d.append(grid,el('p',left?'You have '+left+' unanswered questions. Unanswered questions count as incorrect if you submit.':'All questions have been answered.',left?'test-warning':'muted'));}
 const back=button('Back to Test',()=>closeTestDialog());const submit=button(label,async()=>{closeTestDialog();if(attempt===a&&! (summary&&a.result))await action();},'primary');d.append(add(el('div',undefined,'test-dialog-actions'),back,submit));d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();back.focus();
}
// R4.19.2: course-local test navigation, using the existing authorized library.
function closeCourseSwitcher(){const d=document.getElementById('alnoor-course-switcher');if(d){if(d.open)d.close();d.remove();}}
async function openCourseSwitcher(a,trigger){
 if(attempt!==a||!course?.id)return;
 const c=course,rect=trigger.getBoundingClientRect();
 const l=await api('library',{course:c.id});
 if(attempt!==a||course?.id!==c.id)return;
 if(!Array.isArray(l.tests))throw Error('Test library unavailable.');
 closeCourseSwitcher();
 const d=el('dialog',undefined,'course-switcher');d.id='alnoor-course-switcher';d.setAttribute('aria-labelledby','course-switcher-title');
 const title=el('h2',c.name);title.id='course-switcher-title';
 const close=button('×',closeCourseSwitcher,'course-switcher-close');close.setAttribute('aria-label','Close test switcher');
 d.append(add(el('div',undefined,'course-switcher-head'),title,close));
 const hint=el('p','Select a test in this course','muted');d.append(hint);
 const grid=el('div',undefined,'course-switcher-grid');d.append(grid);
 const controls=el('div',undefined,'course-switcher-controls');d.append(controls);
 const mock=c.code==='DGT-MOCK';let selected=null,timed=true;
 const tests=l.tests.filter(t=>account?.teacher||t.published===true).slice().sort((x,y)=>Number(x.number)-Number(y.number)||String(x.name).localeCompare(String(y.name)));
 const duplicateNumbers=new Set(tests.filter((t,i)=>tests.some((u,j)=>j!==i&&u.number===t.number)).map(t=>t.number));
 const tiles=[];
 const startSelected=(mode,useTimer)=>{
  const t=selected;if(!t||attempt!==a||course?.id!==c.id)return;
  closeCourseSwitcher();
  const action=async()=>{if(attempt!==a||course?.id!==c.id)return;library=l;await start(t,mode,useTimer);};
  if(a.result)return action();
  testDialog('Switch Test?','Leave this attempt and start '+t.name+'? Your current attempt will be left behind.',action,'Start New Attempt');
 };
 function paintControls(){
  controls.replaceChildren();if(!selected){controls.append(el('p','Choose a test to continue.','muted'));return;}
  controls.append(el('strong',selected.name));
  if(mock){controls.append(el('p','30 minutes · Maximum 3 errors','muted'),button('Start Mock Exam',()=>startSelected('exam',true),'primary'));return;}
  controls.append(check('Time limit',timed,v=>{timed=v;}),add(el('div',undefined,'course-switcher-actions'),button('Practice',()=>startSelected('practice',false),'primary'),button('Exam',()=>startSelected('exam',timed),'primary')));
 }
 for(const t of tests){
  const status=l.statuses?.[t.id],current=t.id===a.t.id;
  const label=duplicateNumbers.has(t.number)?t.name+' · '+(l.sections?.find(s=>s.id===t.section_id)?.name||'Collection'):String(t.number??t.name);
  const tile=button(label,()=>{selected=t;for(const [other,b] of tiles){b.classList.toggle('selected',other.id===t.id);b.setAttribute('aria-pressed',String(other.id===t.id));}paintControls();},'course-switcher-tile'+(status===true?' passed':status===false?' failed':'')+(current?' current':''));
  tile.title=t.name+(current?' · Current test':'')+(status===true?' · Passed':status===false?' · Failed':' · Not started')+(!t.published?' · Draft':'');tile.setAttribute('aria-label',tile.title);tile.setAttribute('aria-pressed','false');if(current)tile.setAttribute('aria-current','true');if(duplicateNumbers.has(t.number))tile.classList.add('wide');tiles.push([t,tile]);grid.append(tile);
 }
 if(!tests.length)grid.append(el('p','No available tests.','muted'));
 paintControls();
 d.addEventListener('close',()=>{d.remove();if(trigger.isConnected)trigger.focus();},{once:true});
 d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeCourseSwitcher();}});
 document.body.append(d);d.showModal();
 const width=d.offsetWidth,height=d.offsetHeight;
 d.style.left=Math.max(8,Math.min(rect.left,window.innerWidth-width-8))+'px';
 d.style.top=Math.max(8,Math.min(rect.bottom+6,window.innerHeight-height-8))+'px';
 close.focus();
}
function courseSwitcherButton(a){const b=button((course?.name||'Current course')+' ▾',()=>openCourseSwitcher(a,b),'course-switcher-trigger');b.setAttribute('aria-haspopup','dialog');b.title='Switch test within this course';return b;}

function askFinish(){if(attempt&&!attempt.result)testDialog('Finish Your Test?','Review your progress before submitting.',finish,'Submit All & Finish',true);}
function askRestart(a){testDialog('Restart Test?','Start a new attempt? Your current attempt will be left behind.',()=>start(a.t,a.mode,!!a.attempt.deadline),'Start New Attempt');}
function askLibrary(a){if(a.result)return openLibrary(course);testDialog('Back to Library?','Leave this attempt and return to the test library?',()=>openLibrary(course),'Back to Library');}
function updateTestBar(a){const bar=document.getElementById('test-fixed-actions');if(!bar)return;const ep=view.querySelector('.workspace-edge-prev'),en=view.querySelector('.workspace-edge-next');if(ep)ep.hidden=a.index<=0;if(en)en.hidden=a.index>=a.questions.length-1;bar.querySelector('[data-prev]').disabled=a.index===0;bar.querySelector('[data-next]').disabled=a.index===a.questions.length-1;bar.querySelector('.test-progress').textContent='Question '+(a.index+1)+' / '+a.questions.length+' · '+Object.keys(a.answers).length+' answered';}
function testBar(a){const bar=el('div',undefined,'test-fixed-actions');bar.id='test-fixed-actions';const progress=el('span','','test-progress');const prev=button('← Previous',()=>showQuestion(Math.max(0,a.index-1)));prev.dataset.prev='';const next=button('Next →',()=>showQuestion(Math.min(a.questions.length-1,a.index+1)));next.dataset.next='';bar.append(progress,prev,next,button('Restart',()=>askRestart(a)),button('Back to Library',()=>askLibrary(a)));if(!a.result)bar.append(button('Finish Test',askFinish,'primary'));return bar;}

function forgetResume(){try{sessionStorage.removeItem(resumeKey)}catch{}}
function readResume(){try{return JSON.parse(sessionStorage.getItem(resumeKey)||'null')}catch{return null}}
function saveResume(){const a=attempt;if(!a||!resumeUser)return;try{sessionStorage.setItem(resumeKey,JSON.stringify({user:resumeUser,id:a.attempt.id,index:a.index,en:a.en,es:a.es,punjabiVideos:a.punjabiVideos===true,workspaceFocus:workspaceFocus(a),workspaceNav:workspaceNavigator(a),side:a.classView?.before.side??a.side,imgSide:a.classView?.before.imgSide??a.imgSide,all:a.classView?.before.all??a.all,scroll:a.classView?.before.scroll??window.scrollY,edits:account?.teacher?Object.keys(a.teacherEdits||{}).map(Number):[]}))}catch{}}
function startClock(){clearInterval(timer);if(attempt?.result)return;timer=setInterval(()=>{if(!attempt||attempt.result)return;clock();if(attempt.attempt.deadline&&Date.now()>=Date.parse(attempt.attempt.deadline))run(finish)},1000)}
async function restoreAttempt(saved){
 const r=await api('resume',{attempt:saved.id,selection_v:1});
 const index=Number.isInteger(saved.index)?Math.max(0,Math.min(r.questions.length-1,saved.index)):0;
 course=r.course;library={permissions:r.permissions};
 clear();attempt={source_indices:r.source_indices,shuffled:r.shuffled===true,attempt:r.attempt,t:r.test,mode:r.mode,index,answers:r.answers||{},feedback:{},questions:r.questions,permissions:r.permissions,en:!!saved.en&&r.permissions.en,es:!!saved.es&&r.permissions.es,punjabiVideos:false,workspaceFocus:saved.workspaceFocus!==false,workspaceNav:['hidden','right','below'].includes(saved.workspaceNav)?saved.workspaceNav:'hidden',side:!!saved.side,imgSide:!!saved.imgSide,all:!!account?.teacher&&!!saved.all,loaded:new Set(r.questions.map((_,i)=>i)),batchAt:Date.now(),result:r.result};
 const a=attempt;if(!a.en&&!a.es){a.en=r.permissions.en;a.es=r.permissions.es;}
 if(a.mode==='practice')r.questions.forEach((q,i)=>{if(q.correct!==undefined)a.feedback[i]=q;});
 if(account?.teacher&&!a.shuffled&&a.mode==='practice'&&Array.isArray(saved.edits)){
  a.teacherEdits={};for(const i of [...new Set(saved.edits)].filter(i=>Number.isInteger(i)&&i>=0&&i<a.questions.length)){try{const x=await api('editor-load',{test:a.t.id,index:sourceIndex(a,i)});a.teacherEdits[i]={question:{...x.question,imgs:x.previews.imgs,refs:x.previews.refs,learning_imgs:x.previews.learning_imgs??[]},answer:undefined};}catch{ /* original authorized question remains available */ }}
 }
 if(!a.result&&a.attempt.deadline&&Date.now()>=Date.parse(a.attempt.deadline))await finish();else render();
 startClock();requestAnimationFrame(()=>{if(attempt===a){window.scrollTo(0,Number.isFinite(saved.scroll)?Math.max(0,saved.scroll):0);saveResume();}});
}
async function boot(session){
 resumeUser=session.user.id;const saved=readResume(),adminSaved=readAdmin();await home();if(account.policy?.suspended_at)return;if(saved?.user!==resumeUser||typeof saved.id!=='string'){if(account.teacher&&adminSaved?.user===resumeUser){adminCourse=adminSaved.course||'';await adminPanel();}return;}
 async function retryRestore(){try{await restoreAttempt(saved)}catch(e){await home();learningAlert('Could not restore test: '+e.message);view.prepend(button('Retry previous test',retryRestore));}}
 await retryRestore();
}
window.addEventListener('pagehide',saveResume);window.addEventListener('scroll',saveResume,{passive:true});
async function home(){forgetAdmin();clear();account=await api('home');$('login').hidden=true;$('nav').hidden=false;$('logout').hidden=false;$('admin').hidden=!account.teacher;$('editor').hidden=!account.teacher;$('export-manager').hidden=!account.teacher;$('roadmap').hidden=!account.teacher;const p=add(el('section'),el('h2','Welcome, '+account.name),el('p','My Courses','muted'));const g=el('div',undefined,'grid');if(account.policy?.suspended_at)p.append(el('p','Learning access suspended due to inactivity. Please contact the academy.','failed'));else if(account.policy?.auto_block&&(account.teacher||!account.courses.length))p.append(el('p','Learning inactivity limit: '+account.policy.inactivity_days+' days. Keep practising regularly.','muted'));for(const c of account.courses){const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());const days=c.expires_on?Math.round((Date.parse(c.expires_on)-Date.parse(today))/86400000):null;const label=c.name+(c.expires_on?' · Valid until '+c.expires_on.split('-').reverse().join('/'):'')+(c.reason?' · '+c.reason:account.policy?.expiry_enabled&&days!==null&&days>=0?' · '+days+' days remaining':'');if(account.teacher&&!c.reason&&account.policy?.expiry_enabled&&days!==null&&days>=0&&days<=15)p.append(el('p',c.name+': '+(days===0?'Access expires today.':`Access expires in ${days} days.`)+(days<=3?' Contact the academy if you need an extension.':''),'muted'));const tile=button(account.teacher?label:c.name,()=>openLibrary(c),'tile');tile.disabled=!!c.reason;if(c.reason)tile.title=c.reason;g.append(tile);}if(!account.teacher&&account.courses.length)p.append(workspaceStudentAccessBox(account.courses,account.policy));p.append(g);if(!account.courses.length)p.append(el('p','No courses assigned. Contact your teacher.'));view.append(p)}
async function openLibrary(c){forgetAdmin();clear();course=c;library=await api('library',{course:c.id});let query='',filter='all',section='all';const p=add(el('section'),el('h2',c.name));const search=el('input');search.placeholder='Search test number';const f=select([['all','All statuses'],['new','Not started'],['pass','Passed'],['fail','Failed']]);const s=select([['all','All collections'],...library.sections.map(x=>[x.id,x.name])]);const g=el('div',undefined,'grid test-library-grid'),bar=el('div',undefined,'bar');function draw(){let list=library.tests.filter(t=>(section==='all'||t.section_id===section)&&(!query||t.name.toLowerCase().includes(query)||String(t.number).includes(query))&&(filter==='all'||(filter==='new'?library.statuses[t.id]===undefined:library.statuses[t.id]===(filter==='pass'))));g.replaceChildren();for(const t of list){const state=library.statuses[t.id];const card=button(t.name,()=>choose(t),'tile '+(state===undefined?'':state?'passed':'failed'));const statusLabel=state===undefined?'Not started':state?'Passed':'Failed';card.title=t.name+' — '+statusLabel;card.setAttribute('aria-label',t.name+', '+statusLabel);g.append(card)}if(!list.length)g.append(el('p','No matching tests.','muted'));bar.replaceChildren(el('span',`${list.length} ${list.length===1?'test':'tests'}`))}search.oninput=()=>{query=search.value.toLowerCase().trim();draw()};f.onchange=()=>{filter=f.value;draw()};s.onchange=()=>{section=s.value;draw()};p.append(button('Back to My Courses',home),add(el('div',undefined,'bar'),search,f,s),g,bar);view.append(p);draw()}
function choose(t){const p=add(el('section'),el('h2',t.name));if(course?.code==='DGT-MOCK'){p.append(el('p','30 questions · 30 minutes · Maximum 3 errors. Answers and source codes become available after submission.','muted'),add(el('div',undefined,'bar'),button('Start Mock Exam',()=>start(t,'exam',true),'primary'),button('Back',()=>openLibrary(course))));view.replaceChildren(p);return;}let timed=true;p.append(check('Time limit',true,v=>timed=v),add(el('div',undefined,'bar'),button('Practice',()=>start(t,'practice',false),'primary'),button('Exam',()=>start(t,'exam',timed),'primary'),button('Back',()=>openLibrary(course))));view.replaceChildren(p)}
async function start(t,mode,timed){
 const previous=attempt,carry=!!previous?.workspaceNative&&!previous.classView&&document.fullscreenElement===document.documentElement;
 const pending=previous?Promise.resolve(false):requestWorkspaceNative();
 let r;try{r=await api('start',{test:t.id,mode,timed,selection_v:1});}catch(e){if(await pending)exitWorkspaceNative();throw e;}
 clear(carry);attempt={...r,t,mode,index:0,answers:{},feedback:{},permissions:r.permissions??library.permissions,en:(r.permissions??library.permissions).en,es:(r.permissions??library.permissions).es,side:true,imgSide:true,punjabiVideos:false,all:false,loaded:new Set(),batchAt:0,workspaceFocus:true,workspaceNav:'hidden',workspaceNative:carry};
 const a=attempt;const native=await pending;if(attempt!==a){if(native&&!attempt?.workspaceNative&&!attempt?.classView)exitWorkspaceNative();return;}a.workspaceNative=(carry||native)&&document.fullscreenElement===document.documentElement;
 saveResume();await showQuestion(0);startClock();
}
async function loadQuestion(a,i){const r=await api('question',{attempt:a.attempt.id,index:i});if(!await verifyAttemptLanguages(a,r.permissions))return false;a.questions[i]=r.question;a.loaded.add(i);if(a.mode==='practice'&&r.question.correct!==undefined)a.feedback[i]=r.question;return true;}
function jumpQuestion(i){stopMcqListening();const a=attempt;if(!a)return;a.index=i;for(const b of view.querySelectorAll('[data-question-nav]'))b.classList.toggle('current',Number(b.dataset.questionNav)===i);$('question-'+i)?.scrollIntoView({block:'start'});updateTestBar(a);saveResume();}
async function showQuestion(i){stopMcqListening();const a=attempt;if(!a)return;if(a.all){jumpQuestion(i);return}if(!a.result&&!await loadQuestion(a,i))return;if(attempt!==a)return;a.index=i;render();if(a.classView||workspaceFocus(a))window.scrollTo(0,0)}
async function verifyAttemptLanguages(a,p){
 if(!p||p.en===a.permissions.en&&p.es===a.permissions.es&&!!p.dgt_single===!!a.permissions.dgt_single)return true;
 if(!a.permissions.dgt_single&&!p.dgt_single){clear();throw Error('Course language permissions changed. Return to My Courses and restart the test.');}
 // Reuse the same saved attempt, not a new test. Resume fetches answers and current authorized content.
 saveResume();const saved=readResume();
 if(!saved||saved.id!==a.attempt.id)throw Error('Language changed. Refresh the page to resume your test.');
 // Close overlays that could keep the previous vocabulary visible after authorization changes.
 for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
 try{await restoreAttempt(saved);learningAlert('Your DGT language has been updated. Your existing answers and test progress were restored.');}
 catch(e){clear();try{sessionStorage.setItem(resumeKey,JSON.stringify(saved));}catch{}throw Error('Language changed. Reload this page to retry your existing test. '+e.message);}
 return false;
}
async function toggleQuestions(){
 const a=attempt;if(!a||!account?.teacher)return;
 if(a.all){a.all=false;render();$('question-'+a.index)?.scrollIntoView({block:'start'});return;}
 if(!a.result){
  const expired=()=>a.attempt.deadline&&Date.now()>=Date.parse(a.attempt.deadline);
  if(expired()){await finish();}
  else if(!a.batchAt||Date.now()-a.batchAt>=45*60000){
   const status=$('status');status.textContent='Loading all questions…';status.classList.add('loading-questions');
   try{
    const r=await api('questions-batch',{attempt:a.attempt.id});
    if(attempt!==a)return;
    if(!await verifyAttemptLanguages(a,r.permissions))return;
    if(r.finished) {clear();throw Error('This attempt has already finished. Return to My Courses.');}
    if(!Array.isArray(r.questions)||r.questions.length!==a.questions.length)throw Error('Incomplete question batch. Please try again.');
    a.questions=r.questions;a.loaded=new Set(r.questions.map((_,i)=>i));a.batchAt=Date.now();
    if(a.mode==='practice')r.questions.forEach((q,i)=>{if(q.correct!==undefined)a.feedback[i]=q;});
    if(expired())await finish();
   }finally{status.classList.remove('loading-questions');status.textContent='';}
  }
 }
 if(attempt!==a)return;a.all=true;render();jumpQuestion(a.index);
}
function clock(){const x=$('clock');if(!x||!attempt)return;const a=attempt.attempt;const n=attempt.result?attempt.result.seconds:a.deadline?Math.max(0,Math.ceil((Date.parse(a.deadline)-Date.now())/1000)):Math.floor((Date.now()-Date.parse(a.started_at))/1000);x.textContent=`${Math.floor(n/60)}:${String(n%60).padStart(2,'0')} ${attempt.result?'taken':a.deadline?'remaining':'elapsed'}`}
let fontSize=22;try{const n=Number(localStorage.getItem('alnoor-learning-font'));if(n>=14&&n<=40)fontSize=n}catch{}
function applyFont(n){fontSize=Math.max(14,Math.min(40,Number(n)||22));document.documentElement.style.setProperty('--learning-font',fontSize+'px');try{localStorage.setItem('alnoor-learning-font',String(fontSize))}catch{}}
function fontControl(){const slider=el('input');slider.type='range';slider.min='14';slider.max='40';slider.step='1';slider.value=fontSize;slider.setAttribute('aria-label','Question font size');const value=el('strong',fontSize+'px');const update=n=>{applyFont(n);saveResume();slider.value=fontSize;value.textContent=fontSize+'px'};slider.oninput=()=>update(slider.value);return add(el('div',undefined,'font-control'),el('span','FONT SIZE'),button('−',()=>update(fontSize-2)),slider,button('+',()=>update(fontSize+2)),value,button('Reset',()=>update(22)))}
applyFont(fontSize);
// Teacher-only display overlay: never mutate the attempt's original scored questions.
function sourceIndex(a,i){return a.source_indices?.[i]??i;}
function displayIndex(a,i){return a.source_indices?a.source_indices.indexOf(i):i;}
function editorForAttempt(a,i){return openMcqEditor(api,{...(a&&i!==undefined?{courseId:course.id,testId:a.t.id,index:sourceIndex(a,i)}:{}),onSaved:changes=>applyTeacherEdits(a,changes)});}
function applyTeacherEdits(a,changes){
 if(!account?.teacher||!a||attempt!==a||a.shuffled)return;
 const relevant=changes.filter(x=>x.testId===a.t.id&&Number.isInteger(x.index)).map(x=>({...x,index:displayIndex(a,x.index)})).filter(x=>x.index>=0&&x.index<a.questions.length);
 if(!relevant.length)return;
 const anchorIndex=a.all?(relevant.find(x=>$('question-'+x.index))?.index??a.index):a.index;
 const before=$('question-'+anchorIndex)?.getBoundingClientRect().top;
 const scroll=window.scrollY;
 a.teacherEdits??={};
 for(const x of relevant){const q=x.question;a.teacherEdits[x.index]={question:{...q,imgs:x.previews.imgs,refs:x.previews.refs,learning_imgs:x.previews.learning_imgs??[]},answer:undefined};}
 render();
 const after=$('question-'+anchorIndex)?.getBoundingClientRect().top;
 if(Number.isFinite(before)&&Number.isFinite(after))window.scrollBy(0,after-before);else window.scrollTo(0,scroll);
}
function questionPanel(a,i){const edited=account?.teacher?a.teacherEdits?.[i]:null,q=edited?edited.question:a.questions[i],fb=edited?(edited.answer!==undefined&&a.mode==='practice'?q:null):(a.result?q:a.feedback[i]),panel=el('div',undefined,'panel question-panel');panel.id='question-'+i;const questionHeader=add(el('div',undefined,'question-toolbox-header'),el('p',`QUESTION ${i+1} / ${a.questions.length} · ${Object.keys(a.answers).length} answered`,'muted'));panel.append(questionHeader);const mockActive=course?.code==='DGT-MOCK'&&!a.result;const mockCourse=course?.code==='DGT-MOCK';if(a.result&&/^T[1-9]\d*Q[1-9]\d*$/.test(q.source_code||'')){const source=el('span',q.source_code,'mock-source-code');source.title='Original test and question';questionHeader.append(source);}if(a.result||a.mode==='practice'){const savedTeaching=account?.teacher&&a.shuffled?a.originalTeachingPreview?.[i]:null;const teach=savedTeaching||{...q,...fb,teaching:fb?.teaching||q.teaching,correct:fb?.correct??q.teachingCorrect??q.correct};for(const [key,label] of [['roman','R'],['urdu','U']]){const control=button(label,()=>openTeachingReference(teach,key,{showAnswer:!!account?.teacher||Number.isInteger(teach.correct)}),'smart-circle smart-header-language');control.title=key==='roman'?'Roman Urdu':'Urdu';questionHeader.append(control);}}const toolbox=el('div',undefined,'question-toolbox-body');
 const tevQuestion={...q,teaching:fb?.teaching||q.teaching};
 const tevAllowed=a.mode==='practice'&&!a.shuffled;
 const tevHas=tevAllowed&&teachingModes(tevQuestion).T;
 const inClass=liveAllowed(a)&&!!a.classView;
 const tevControls=el('div',undefined,inClass?'live-class-teaching':'tev-controls');
 if(inClass){tevControls.hidden=true;panel.append(tevControls);}else if(tevHas||(a.mode==='practice'&&!a.result))panel.append(tevControls);
 if(account?.teacher&&!mockCourse){const snapshot=button('⇩ Download JPG',async()=>{snapshot.disabled=true;snapshot.textContent='Preparing JPG…';try{const record=await api('question-snapshot',{attempt:a.attempt.id,index:sourceIndex(a,i),edited:!!edited});if(attempt!==a||!account?.teacher)return;if(!a.shuffled&&!sameVisibleQuestion(q,record.question,{es:a.es,en:a.en,edited:!!edited}))throw Error('Question has changed. Reload the teaching preview before downloading.');await downloadQuestionJpg(record,{index:sourceIndex(a,i),es:a.es,en:a.en,side:a.imgSide,fontSize},async j=>(await api('export-image',{test:record.test.id,revision:record.test.revision,index:sourceIndex(a,i),field:'imgs',image:j,...(!edited?{attempt:a.attempt.id}:{})})).data,()=>attempt===a&&!!account?.teacher);}catch(e){await smartNotice('JPG not downloaded: '+e.message,{kind:'error'});}finally{snapshot.disabled=false;snapshot.textContent='⇩ Download JPG';}},'mcq-shortcut snapshot-shortcut');toolbox.append(el('p','QUESTION MANAGEMENT','muted'),button('✎ Edit question',()=>editorForAttempt(a,i),'mcq-shortcut'),snapshot);}if(account?.teacher&&!mockCourse){questionHeader.append(button('Y',()=>openDescription(api,course),'smart-circle'));toolbox.append(button('✦ Ask AI / YouTube Titles',async()=>{const record=await api('editor-load',{test:a.t.id,index:sourceIndex(a,i),attempt:a.attempt.id,edited:!!edited});if(attempt!==a||!account?.teacher)return;await openAskAI(api,record,sourceIndex(a,i),async()=>{const fresh=await api('editor-load',{test:a.t.id,index:sourceIndex(a,i)});if(attempt!==a||!account?.teacher)throw Error('Test view changed; open a new attempt.');if(a.shuffled){a.originalTeachingPreview??={};a.originalTeachingPreview[i]={...fresh.question,originalTeachingOrder:true};render();}else applyTeacherEdits(a,[{testId:a.t.id,index:sourceIndex(a,i),question:fresh.question,previews:fresh.previews}]);});},'smart-ask'));}const watchLinks=el('div');studentVideoLinks(watchLinks,q,account?.teacher?{...a,en:true,es:true}:a);if(watchLinks.childElementCount){if(account?.teacher)toolbox.append(el('p','WATCH EXPLANATIONS','muted'));toolbox.append(...watchLinks.children);}if(account?.teacher&&a.shuffled)toolbox.append(el('p','Recording and JPG use original MCQ order. Saved edits apply to new attempts.','muted'));if(!inClass){if(mockActive)toolbox.replaceChildren();toolbox.prepend(workspaceControls(a,i));questionToolbox(panel,toolbox,questionHeader);}else if(!mockActive)questionToolbox(panel,toolbox,questionHeader);if(edited)panel.append(el('p','Updated teaching preview · original attempt score unchanged','muted'));const content=el('div',undefined,a.imgSide&&q.imgs?.length?'qside':''),left=el('div'),heading=el('div',undefined,'question');if(a.es&&q.es)heading.append(el('span',q.es,'es'));if(a.en&&q.en)heading.append(el('span',q.en,'en'));left.append(heading);const tevOptions=[];const pic=el('div',undefined,'picture');for(const src of q.imgs||[]){const im=el('img');im.loading='lazy';im.src=src;im.alt='Question image';if(!inClass)decorateVisualImage(im,im.alt);if(inClass)pic.append(el("div","More Test - AapKaUstaad.com","live-more-tests"));pic.append(brandVisualImage(im))}const reference=a.result||a.mode==='practice'?{...q,...fb}:null;const hasRef=!!(reference?.refs?.length||reference?.feedback_text?.trim());if(hasRef){const refButton=button('ⓘ Reference',()=>{const d=$('ref'),body=d.querySelector('div');body.replaceChildren();if(reference.feedback_text?.trim())body.append(el('p',reference.feedback_text,'reference-text'));for(const src of reference.refs||[]){const im=el('img');im.src=src;im.alt='Reference image';body.append(brandVisualImage(im))}d.showModal()});if(q.imgs?.length)pic.append(refButton);else left.append(refButton)}if(!a.imgSide&&q.imgs?.length)left.append(pic);q.opts.forEach((o,j)=>{const selected=(edited?edited.answer:a.answers[i])===j;const cls=fb&&fb.correct===j?'correct':fb&&selected?'wrong':selected?'answered':'';const b=button('',async()=>{if(inClass)return;if(window.getSelection()?.toString().trim())return;if(edited){if(a.mode==='practice'&&!a.result){edited.answer=j;render();}return;}if(a.result||(a.mode==='practice'&&a.answers[i]!==undefined))return;const r=await api('answer',{attempt:a.attempt.id,index:i,value:j});if((a.permissions.dgt_single||r.permissions?.dgt_single)&&!await verifyAttemptLanguages(a,r.permissions))return;a.answers[i]=j;if(a.mode==='practice')a.feedback[i]=r;a.index=i;render()},'option '+cls);if(a.es&&o[0])b.append(el('span',String.fromCharCode(65+j)+' — '+o[0],'es'));if(a.en&&o[1])b.append(el('span',String.fromCharCode(65+j)+' — '+o[1],'en'));left.append(b);tevOptions.push(b)});content.append(left);if(a.imgSide&&q.imgs?.length)content.append(pic);panel.append(content);if(!inClass&&(a.result||a.mode==='practice')){const gallery=learningImageGallery(q.learning_imgs);if(gallery)panel.append(gallery);}
 let control=null;
 if(tevHas){
  content.classList.add('tev-normal');
  const alternate=el('div',undefined,'tev-alternate');panel.append(alternate);
  a.teachingModes??={};
  control=mountTeachingModes({q:tevQuestion,controls:tevControls,question:heading,options:tevOptions,normal:content,alternate,allowExplanation:!!account?.teacher||Number.isInteger(fb?.correct),initial:a.teachingModes[i]||'',positionKey:'practice:'+String(resumeUser||'local'),flashLanguages:account?.teacher?{en:true,es:true}:{en:!!a.permissions.en,es:!!a.permissions.es},onMode:mode=>{a.teachingModes[i]=mode;toolbox.classList.toggle('tev-only',!inClass&&(mode==='E'||mode==='V'));}});
  // Normal workspace keeps learning circles visible without forcing the control centre open.
 }

 if(a.mode==='practice'&&!a.result){
  if(!tevHas){for(const [letter,label] of [['T','Translation'],['E','Explanation'],['V','Vocabulary'],['P','Translation position'],['W','Word flashcards']]){const pending=el('button',letter,'tev-circle');pending.type='button';pending.disabled=true;pending.title=label+' · teaching content pending';pending.setAttribute('aria-label',pending.title);tevControls.append(pending);}}
  const qflash=button('Q',()=>openQuestionFlashcards({total:a.questions.length,start:i,trigger:qflash,languages:{en:!!a.en,es:!!a.es},active:()=>attempt===a&&!a.result&&a.mode==='practice',load:async j=>{const r=await api('practice-flashcard',{attempt:a.attempt.id,index:j});if(attempt!==a||a.result)return null;if(!await verifyAttemptLanguages(a,r.permissions))return null;return r.question;}}),'tev-circle');qflash.title='Question flashcards · reveal answers without submitting';qflash.setAttribute('aria-label',qflash.title);tevControls.append(qflash);
 }
 if(inClass){
  const state=a.classView;const known=correctIndex(q,fb);const answer=button('A',async()=>{if(attempt!==a||a.classView!==state||!liveAllowed(a))return;if(control?.mode==='E'||control?.mode==='V')control.setMode('');if(state.reveals.has(i)){state.reveals.delete(i);paintAnswer();return;}let correct=known;if(correct===null){const record=await api('question-snapshot',{attempt:a.attempt.id,index:sourceIndex(a,i),edited:!!edited});if(attempt!==a||a.classView!==state||a.index!==i||!liveAllowed(a))return;if(!sameVisibleQuestion(q,record.question,{es:!!a.permissions.es,en:!!a.permissions.en,edited:!!edited}))throw Error('Question changed. Reload the current lesson before revealing the answer.');correct=correctIndex(record.question,null);}if(correct===null)throw Error('Correct answer unavailable');state.reveals.set(i,correct);paintAnswer();},'tev-circle');answer.title='Reveal / hide correct answer';answer.setAttribute('aria-label',answer.title);
  function paintAnswer(){const correct=state.reveals.get(i);answer.setAttribute('aria-pressed',String(state.reveals.has(i)));tevOptions.forEach((b,j)=>{b.classList.toggle('correct',j===correct);b.classList.remove('wrong');});}
  const t=[...tevControls.children].find(b=>b.textContent==='T');if(t)t.after(answer);else tevControls.prepend(answer);paintAnswer();
 }
 // Independent cinema: read-only, authorized practice/review only; never active exam.
 if(!inClass&&!mockCourse&&(a.mode==='practice'||a.result)){
  const cinema=button('▣ MCQ Cinema',()=>{
   const alive=()=>attempt===a&&!!account&&(a.mode==='practice'||!!a.result)&&!a.classView;
   const teacher=!!account?.teacher;
   openMcqCinema({total:a.questions.length,start:i,title:a.t.name,languages:{en:!!a.en,es:!!a.es},teacher,active:alive,
    resolveAnswer:async(j,q)=>{
     if(!alive())throw Error('Cinema is no longer active');
     if(Number.isInteger(q.correct))return q.correct;
     if(a.result||a.mode!=='practice')throw Error('Answer unavailable');
     const r=await api('practice-flashcard',{attempt:a.attempt.id,index:j});
     if(!alive()||!await verifyAttemptLanguages(a,r.permissions))throw Error('Access unavailable');
     const fresh=r.question;
     if(!fresh||JSON.stringify(fresh.opts)!==JSON.stringify(q.opts))throw Error('Question changed. Reopen Cinema.');
     return fresh.correct;
    },
    load:async j=>{const r=await api('question',{attempt:a.attempt.id,index:j});if(!alive()||!await verifyAttemptLanguages(a,r.permissions))return null;return r.question;},
    exportRecord:teacher?async()=>{if(!alive()||!account?.teacher)throw Error('Administrator required');const record=await api('export-test',{test:a.t.id});return {record,privateImage:async args=>{if(!alive()||!account?.teacher)throw Error('Administrator required');return (await api('export-image',args)).data;}};}:null});
  },'mcq-shortcut');
  cinema.title='Independent full-screen MCQ presentation';questionHeader.append(cinema);
 }
  // V2 studio uses only the currently authorised question; no attempt writes.
 const listeningTeacher=!!account?.teacher,listeningReview=!!a.result;
 const listeningAllowed=!mockActive&&(a.mode==='practice'||listeningReview);
 const listeningActive=()=>attempt===a&&!!account&&!!account.teacher===listeningTeacher&&!!a.result===listeningReview&&(a.mode==='practice'||listeningReview);
 const listeningQuestion={...q,teaching:fb?.teaching||q.teaching};
 const listeningAnswer=listeningReview||(a.mode==='practice'&&(listeningTeacher||a.answers[i]!==undefined))?correctIndex(q,fb):null;
 const listeningStudio=listeningAllowed?{question:listeningQuestion,index:i,total:a.questions.length,languages:{es:!!a.es,en:!!a.en},allowTeaching:true,allowExplanation:!!account?.teacher||Number.isInteger(fb?.correct)||listeningReview,getMode:()=>control?.mode||"",correct:listeningAnswer,active:listeningActive,
  resolveAnswer:listeningTeacher&&!listeningReview&&!edited&&a.mode==='practice'&&listeningAnswer===null?async()=>{
   if(!listeningActive())return null;
   const r=await api('practice-flashcard',{attempt:a.attempt.id,index:i});
   if(!listeningActive()||!await verifyAttemptLanguages(a,r.permissions)||!listeningActive())return null;
   const fresh=r.question;
   if(!fresh||fresh.es!==q.es||fresh.en!==q.en||JSON.stringify(fresh.opts)!==JSON.stringify(q.opts))return null;
   return Number.isInteger(fresh.correct)?fresh.correct:null;
  }:null}:null;
 mountMcqListening(panel,questionHeader,listeningStudio); if(!inClass)workspaceQuickToolbar(a,questionHeader,toolbox,tevControls);
 return panel}

// R4.18.2: full-screen teacher view reuses the same attempt and renderer.
function liveAllowed(a){return !!account?.teacher&&mayTeach(a);}
function clearLiveClass(a,exit=true){if(!a?.classView)return;const state=a.classView;a.classView=null;a.all=state.before.all;a.side=state.before.side;a.imgSide=state.before.imgSide;document.body.classList.remove('alnoor-live-class');view.classList.remove('live-class-view');if(exit&&document.fullscreenElement===document.documentElement)document.exitFullscreen().catch(()=>{});}
function toggleLiveClass(a){if(attempt!==a||!liveAllowed(a))return;if(a.classView){const y=a.classView.before.scroll;clearLiveClass(a);render();window.scrollTo(0,y);return;}a.workspaceNative=false;a.classView={before:{all:a.all,side:a.side,imgSide:a.imgSide,scroll:window.scrollY},navigator:'hidden',controls:false,reveals:new Map(),native:false};a.all=false;a.side=true;a.imgSide=true;const state=a.classView;if(!document.fullscreenElement&&document.documentElement.requestFullscreen){document.documentElement.requestFullscreen().then(()=>{if(attempt===a&&a.classView===state)state.native=true;else if(document.fullscreenElement===document.documentElement)document.exitFullscreen().catch(()=>{});}).catch(()=>{});}else if(document.fullscreenElement===document.documentElement)state.native=true;document.body.classList.add('alnoor-live-class');view.classList.add('live-class-view');render();window.scrollTo(0,0);}
document.addEventListener('fullscreenchange',()=>{const a=attempt;if(a?.classView?.native&&!document.fullscreenElement&&!document.querySelector('dialog[open]')){const y=a.classView.before.scroll;clearLiveClass(a,false);render();window.scrollTo(0,y);}});
document.addEventListener('keydown',e=>{const a=attempt;if(!a?.classView||!liveAllowed(a)||e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.repeat||document.querySelector('dialog[open]')||e.target?.closest?.('input,textarea,select,button,[contenteditable=true]'))return;if(e.key==='Escape'){e.preventDefault();toggleLiveClass(a);}else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){const i=a.index+(e.key==='ArrowLeft'?-1:1);if(i>=0&&i<a.questions.length){e.preventDefault();run(async()=>{await showQuestion(i);window.scrollTo(0,0);});}}});

// R4.19.6: presentation-only workspace. Never enable Live Class or teaching access for students.
function workspaceFocus(a){return a.workspaceFocus!==false;}
function workspaceNavigator(a){return ['hidden','right','below'].includes(a.workspaceNav)?a.workspaceNav:'hidden';}
function requestWorkspaceNative(){
 if(document.fullscreenElement||!document.documentElement.requestFullscreen)return Promise.resolve(false);
 try{return document.documentElement.requestFullscreen().then(()=>document.fullscreenElement===document.documentElement,()=>false);}catch{return Promise.resolve(false);}
}
function exitWorkspaceNative(){if(document.fullscreenElement===document.documentElement&&document.exitFullscreen)document.exitFullscreen().catch(()=>{});}
function clearWorkspace(a,keepNative=false){
 document.body.classList.remove('alnoor-test-focus','alnoor-test-edge','alnoor-student-test');view.classList.remove('smart-test-workspace');
 if(a?.workspaceNative){a.workspaceNative=false;if(!keepNative)exitWorkspaceNative();}
}
async function toggleWorkspaceFocus(a){
 if(attempt!==a||a.classView)return;
 if(workspaceFocus(a)){a.workspaceFocus=false;const owned=a.workspaceNative;a.workspaceNative=false;if(owned)exitWorkspaceNative();render();return;}
 a.workspaceFocus=true;const pending=requestWorkspaceNative();render();const native=await pending;
 if(attempt===a&&workspaceFocus(a)&&!a.classView)a.workspaceNative=native&&document.fullscreenElement===document.documentElement;
 else if(native&&!attempt?.classView&&!attempt?.workspaceNative)exitWorkspaceNative();
}
function reopenWorkspaceControls(a,i){
 if(attempt!==a||a.classView)return;
 const panel=$('question-'+i)||$('question-'+a.index),toggle=panel?.querySelector('.question-toolbox-toggle');
 if(toggle&&toggle.getAttribute('aria-expanded')!=='true')toggle.click();
}
async function workspaceChange(a,i,fn){
 if(attempt!==a||a.classView)return;
 const open=$('question-'+i)?.querySelector('.question-toolbox-toggle')?.getAttribute('aria-expanded')==='true';
 await fn();if(open)reopenWorkspaceControls(a,i);
}
function workspaceControls(a,i){
 const group=el('div',undefined,'workspace-control-centre');
 const heading=el('p','Smart Control Centre','workspace-control-title');
 const grid=el('div',undefined,'workspace-control-grid');
 const item=(letter,label,state,fn)=>{
  const b=button('',fn,'workspace-control-item');b.type='button';
  b.append(el('span',letter,'workspace-letter'),add(el('span',undefined,'workspace-control-copy'),el('strong',label),el('small',state)));
  b.setAttribute('aria-label',label+' — '+state);return b;
 };
 grid.append(item('F','Full Screen',workspaceFocus(a)?'Exit focused view':'Enter focused view',()=>toggleWorkspaceFocus(a)));
 const nav=workspaceNavigator(a);
 grid.append(item('N','Navigator',({hidden:'Hidden',right:'Right',below:'Below'})[nav],()=>workspaceChange(a,i,()=>{a.workspaceNav=({hidden:'right',right:'below',below:'hidden'})[nav];a.side=a.workspaceNav==='right';render();})));
 if(a.all?a.questions.some((x,j)=>((account?.teacher&&a.teacherEdits?.[j]?.question)||x).imgs?.length):((account?.teacher&&a.teacherEdits?.[i]?.question)||a.questions[i])?.imgs?.length){
  grid.append(item('G','Image Position',a.imgSide?'Right':'Below',()=>workspaceChange(a,i,()=>{a.imgSide=!a.imgSide;render();})));
 }
 const fonts=el('div',undefined,'workspace-font-panel');fonts.hidden=true;
 const c=item('C','Display Settings','Font size / reset',()=>{fonts.hidden=!fonts.hidden;fonts.replaceChildren();if(!fonts.hidden)fonts.append(fontControl());c.setAttribute('aria-expanded',String(!fonts.hidden));});c.setAttribute('aria-expanded','false');grid.append(c);
 for(const [lang,letter,label] of [['es','S','Español'],['en','D','English']]){
  if(!a.permissions[lang])continue;
  const other=lang==='es'?'en':'es';
  if(!account?.teacher&&!a.permissions[other])continue;
  const b=item(letter,label,a[lang]?'Visible':'Hidden',()=>workspaceChange(a,i,()=>{a[lang]=!a[lang];if(!a.es&&!a.en)a[lang]=true;render();}));
  if(!a.permissions[other]){b.disabled=true;b.title='Assigned language';b.setAttribute('aria-label',label+' — assigned language');}
  grid.append(b);
 }
 group.append(heading,grid,fonts);
 const extras=el('div',undefined,'workspace-extra-controls');
 if(account?.teacher)extras.append(button(a.all?'Show one question at a time':'Show all questions on one page',()=>workspaceChange(a,i,toggleQuestions),'display-toggle'));
 if(liveAllowed(a))extras.append(button('F · Teacher Live Class',()=>{a.workspaceNative=false;toggleLiveClass(a);},'primary'));
 group.append(extras);return group;
}
document.addEventListener('fullscreenchange',()=>{
 const a=attempt;if(!a||a.classView||!a.workspaceNative||document.fullscreenElement)return;
 a.workspaceNative=false;a.workspaceFocus=false;render();
});

// R4.19.6.2: presentation-only quick controls and casual-copy deterrent.
function workspaceQuickToolbar(a,header,toolbox,tevControls){
 const strip=el('div',undefined,'workspace-quick-strip');
 const left=el('div',undefined,'workspace-quick-learning');
 const langs=el('div',undefined,'workspace-quick-languages');
 const right=el('div',undefined,'workspace-quick-actions');
 if(tevControls.childElementCount)left.append(tevControls);
 const items=[...toolbox.querySelectorAll('.workspace-control-item')];
 const find=key=>items.find(b=>b.querySelector('.workspace-letter')?.textContent===key);
 const toggle=header.querySelector('.question-toolbox-toggle');
 const addQuick=(key,host)=>{
  const original=find(key);if(!original||original.disabled)return;
  const label=original.getAttribute('aria-label')||key;
  const b=el('button',key,'workspace-quick-button');b.type='button';b.title=label;b.setAttribute('aria-label',label);
  b.onclick=()=>{
   if(attempt!==a||a.classView)return;
   if(key==='C'&&toggle?.getAttribute('aria-expanded')!=='true'){
    toggle?.click();if(original.getAttribute('aria-expanded')==='true')return;
   }
   original.click();
  };
  host.append(b);
 };
 for(const key of ['S','D'])addQuick(key,langs);
 for(const key of ['F','C','N','G'])addQuick(key,right);
 for(const b of [...header.children].filter(x=>x.tagName==='BUTTON'))right.append(b);
 strip.append(left,langs,right);header.append(strip);
}
function workspaceEdgeArrows(a){
 const make=(delta,label,cls)=>{
  const b=button(delta<0?'‹':'›',async()=>{
   if(attempt!==a)return;const next=a.index+delta;
   if(next<0||next>=a.questions.length)return;
   await showQuestion(next);if(attempt===a&&!a.all)window.scrollTo(0,0);
  },'workspace-edge-arrow '+cls);
  b.type='button';b.title=label;b.setAttribute('aria-label',label);
  return b;
 };
 return [make(-1,'Previous question','workspace-edge-prev'),make(1,'Next question','workspace-edge-next')];
}
function workspaceStudentAccessBox(courses,policy){
 const box=el('div',undefined,'student-access-box');
 box.append(el('h3','Student Learning Access'));
 const link=el('a','AapKaUstaad.com');link.href='https://aapkaustaad.com/';link.target='_blank';link.rel='noopener noreferrer';box.append(link);
 if(policy?.auto_block&&!policy.suspended_at)box.append(el('span','Learning inactivity limit: '+policy.inactivity_days+' days. Keep practising regularly.','muted'));
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 const date=Object.fromEntries(parts.map(x=>[x.type,x.value]));const today=date.year+'-'+date.month+'-'+date.day;
 const groups=new Map();
 for(const c of courses){const key=JSON.stringify([c.expires_on??null,c.reason??null]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(c);}
 for(const group of groups.values()){
  const c=group[0],entry=el('div',undefined,'student-access-entry');
  entry.append(el('strong',groups.size===1?'All assigned courses':group.map(x=>x.name).join(' · ')));
  if(c.expires_on){
   entry.append(el('span',(policy?.expiry_enabled===false?'Recorded expiry (not enforced) ':'Valid until ')+c.expires_on.split('-').reverse().join('/')));
   const days=Math.round((Date.parse(c.expires_on)-Date.parse(today))/86400000);
   if(policy?.expiry_enabled&&!c.reason&&Number.isFinite(days)&&days>=0){
    entry.append(el('span',days+' days remaining','student-access-days'));
    if(days<=15)entry.append(el('span',(days===0?'Access expires today.':`Access expires in ${days} days.`)+(days<=3?' Contact the academy if you need an extension.':''),'student-access-warning'));
   }
  }else entry.append(el('span','No expiry date assigned'));
  if(c.reason)entry.append(el('span',c.reason,'student-access-warning'));
  box.append(entry);
 }
 return box;
}
// Do not prevent normal input editing, browser navigation, or accessibility shortcuts outside test content.
const studentProtectedSelector='#view .question-panel, #ref, #svs-image-viewer, .alnoor-question-flashcards, .alnoor-word-flashcards, .smart-dialog .smart-body';
function studentCopyActive(){return !!attempt&&!!account&&!account.teacher;}
function studentEditable(target){return !!target?.closest?.('input,textarea,select,[contenteditable=true]');}
function studentProtectedTarget(target){return !!target?.closest?.(studentProtectedSelector)&&!studentEditable(target);}
function studentProtectedSelection(){
 const sel=window.getSelection();if(!sel||sel.isCollapsed)return false;
 for(let i=0;i<sel.rangeCount;i++)for(const node of document.querySelectorAll(studentProtectedSelector)){
  try{if(sel.getRangeAt(i).intersectsNode(node))return true;}catch{}
 }
 return false;
}
for(const type of ['selectstart','dragstart','contextmenu','copy','cut'])document.addEventListener(type,e=>{
 if(!studentCopyActive()||studentEditable(e.target))return;
 if(studentProtectedTarget(e.target)||((type==='copy'||type==='cut')&&studentProtectedSelection()))e.preventDefault();
},true);
document.addEventListener('keydown',e=>{
 if(!studentCopyActive()||studentEditable(e.target)||!(e.ctrlKey||e.metaKey)||e.altKey)return;
 const key=e.key.toLowerCase();
 const scoped=studentProtectedTarget(e.target)||studentProtectedSelection()||e.target===document.body||e.target===document.documentElement;
 if(scoped&&(['a','c','x','insert'].includes(key)))e.preventDefault();
},true);

function render(){const a=attempt;if(!a)return;if(!account?.teacher)a.all=false;a.punjabiVideos=false;const i=a.index,q=(account?.teacher&&a.teacherEdits?.[i]?.question)||a.questions[i];const scrollY=window.scrollY;const inClass=liveAllowed(a)&&!!a.classView;document.body.classList.toggle('alnoor-test-focus',!inClass&&workspaceFocus(a));view.classList.toggle('smart-test-workspace',!inClass);document.body.classList.toggle('alnoor-test-edge',!inClass);document.body.classList.toggle('alnoor-student-test',!account?.teacher);const toolbar=add(el('div',undefined,'bar'));if(!inClass)toolbar.append(button('Back to library',()=>askLibrary(a)),courseSwitcherButton(a));toolbar.append(el('strong',a.t.name+' · '+a.mode));if(!inClass)toolbar.append(button('Navigator: '+(a.side?'Right':'Bottom'),()=>{a.side=!a.side;render()}));if(!inClass&&liveAllowed(a))toolbar.append(button('F · Live Class',()=>toggleLiveClass(a),'primary'));if(a.all?a.questions.some((x,j)=>((account?.teacher&&a.teacherEdits?.[j]?.question)||x).imgs?.length):q.imgs?.length)toolbar.append(button('Image: '+(a.imgSide?'Right':'Below'),()=>{a.imgSide=!a.imgSide;render()}));for(const lang of ['es','en'])if(a.permissions[lang])toolbar.append(check(lang==='es'?'Español':'English',a[lang],v=>{a[lang]=v;if(!a.es&&!a.en)a[lang]=true;render()}));const clk=el('strong');clk.id='clock';toolbar.append(clk,fontControl());if(!inClass&&account?.teacher)toolbar.append(button(a.all?'Show one page at a time':'Show all questions on one page',toggleQuestions,'display-toggle'));const layout=el('div',undefined,'layout'+(a.side?' side':'')+(a.all?' all-questions':'')),panels=el('div',undefined,'question-panels');if(a.result)panels.append(add(el('div',undefined,'panel'),el('h2',`${a.result.passed?'Passed':'Failed'} · ${a.result.score}/${a.result.total}`,a.result.passed?'correct':'wrong')));for(const j of (a.all?a.questions.map((_,j)=>j):[i]))panels.append(questionPanel(a,j));const nav=add(el('div',undefined,'panel'),el('h3','Question navigator')),nums=el('div',undefined,'numbers');a.questions.forEach((x,j)=>{const f=a.result?x:a.feedback[j];const n=button(String(j+1),()=>showQuestion(j),(f?(a.answers[j]===f.correct?'correct':'wrong'):a.answers[j]!==undefined?'answered':'')+(j===i?' current':''));n.dataset.questionNav=String(j);nums.append(n)});nav.append(nums);if(!inClass){if(account?.teacher)nav.append(button(a.all?'Show one page at a time':'Show all questions on one page',toggleQuestions,'display-toggle'));if(!a.result)nav.append(button('Finish test',askFinish,'primary'));}layout.append(panels,nav);if(!inClass){const courseButton=toolbar.querySelector('.course-switcher-trigger');toolbar.replaceChildren(courseButton,el('strong',a.t.name+' · '+a.mode),clk);toolbar.classList.add('workspace-top');const position=workspaceNavigator(a);nav.hidden=position==='hidden';layout.classList.toggle('side',position==='right');}view.classList.add('test-active-view');if(inClass){const panel=panels.querySelector('.question-panel');const chrome=buildClassChrome({a,toolbar,layout,nav,panel,enterExit:()=>run(()=>toggleLiveClass(a)),change:fn=>run(()=>{fn();render();}),go:j=>run(async()=>{if(j>=0&&j<a.questions.length){await showQuestion(j);window.scrollTo(0,0);}})});view.replaceChildren(...chrome);}else view.replaceChildren(toolbar,layout,testBar(a),...workspaceEdgeArrows(a));updateTestBar(a);clock();if(a.all)window.scrollTo(0,scrollY);saveResume()}
async function finish(){if(!attempt||attempt.result)return;closeVisualViewer();closeCourseSwitcher();closeQuestionFlashcards();const a=attempt;const r=await api('finish',{attempt:a.attempt.id});if((a.permissions.dgt_single||r.permissions?.dgt_single)&&!await verifyAttemptLanguages(a,r.permissions))return;closeTestDialog();attempt.result=r.result;attempt.questions=r.questions;clearInterval(timer);render()}
let adminPage=0,adminCourse='',studentSearch='';
function mountStudentSearch(root,cid){
 const input=el('input');input.type='search';input.placeholder='Search student by name…';input.maxLength=150;input.value=studentSearch;input.setAttribute('aria-label','Search students by any part of name');
 const note=el('p',undefined,'muted');note.setAttribute('role','status');const results=el('div');const prev=el('button','Previous'),next=el('button','Next'),pageLabel=el('span');prev.disabled=next.disabled=true;
 const reset=el('button','Clear');reset.type=prev.type=next.type='button';root.append(add(el('div',undefined,'bar student-search-bar'),input,reset),note,results,add(el('div',undefined,'bar'),prev,pageLabel,next));
 let generation=0,delay;const panelEpoch=epoch;
 async function load(page){const ticket=++generation;prev.disabled=next.disabled=true;results.replaceChildren();note.textContent='Searching students…';pageLabel.textContent='';
  try{const data=await api('student-search',{course:cid,search:studentSearch,page});if(ticket!==generation||panelEpoch!==epoch||!root.isConnected)return;
   adminPage=data.page;note.textContent=data.total+' matching student'+(data.total===1?'':'s');pageLabel.textContent='Page '+(data.page+1)+' / '+Math.max(1,Math.ceil(data.total/25));prev.disabled=data.page===0;next.disabled=(data.page+1)*25>=data.total;
   const table=el('table');table.append(add(el('tr'),...['Student','Master account','Course access','Last activity (selected course)'].map(t=>el('th',t))));
   for(const s of data.students){const a=data.access.find(x=>x.user_id===s.id);const picker=coursePicker(s,{edge:(_name,{action,...extra})=>api(action,extra),element:el,status:(message,error=false)=>{if(error){learningAlert(message);return;}const n=$('status');n.textContent=message;n.classList.toggle('course-success',true)}});table.append(add(el('tr'),el('td',s.display_name),el('td',s.active?'Active':'Revoked'),add(el('td'),picker),el('td',a?new Date(a.last_activity).toLocaleDateString():'Group / not assigned')));}
   if(data.students.length)results.append(add(el('div',undefined,'scroll'),table));else results.append(el('p','No matching students found.','muted'));
  }catch(e){if(ticket!==generation||panelEpoch!==epoch||!root.isConnected)return;note.textContent=e.message||'Student search failed.';const retry=el('button','Retry');retry.onclick=()=>load(page);results.append(retry);}
 }
 function change(){studentSearch=input.value;adminPage=0;generation++;clearTimeout(delay);prev.disabled=next.disabled=true;results.replaceChildren();note.textContent='Searching students…';pageLabel.textContent='';delay=setTimeout(()=>{if(root.isConnected&&panelEpoch===epoch)load(0)},300);}
 input.oninput=change;reset.onclick=()=>{input.value='';change();input.focus()};prev.onclick=()=>load(Math.max(0,adminPage-1));next.onclick=()=>load(adminPage+1);load(adminPage);
}
async function adminPanel(){clear();const d=await api('admin',{page:adminPage});rememberAdmin();const p=add(el('section'),el('h2','Learning Administration'));const shuffle={enabled:!!d.settings.shuffle_options,practice:false,exam:d.settings.shuffle_exam!==false,teacher:d.settings.shuffle_teacher===true};p.append(el('h3','Universal Answer Shuffle'),el('p','All courses · New exam attempts only · Practice keeps original answer order. Protected questions keep their original options. MCQ Editor and Recording Studio always use original order.','muted'),add(el('div',undefined,'bar'),check('Enable for all courses',shuffle.enabled,v=>shuffle.enabled=v),check('Exam',shuffle.exam,v=>shuffle.exam=v),check('Include Admin / Teacher test attempts',shuffle.teacher,v=>shuffle.teacher=v),button('Save shuffle settings',async()=>{await api('option-shuffle-settings',shuffle);await adminPanel();$('status').textContent='Shuffle settings saved.';$('status').classList.add('course-success');})));mountCourseCreator({p,d,el,add,button,api,adminPanel,onCreated:code=>{pendingCourseCode=code}});if(pendingCourseCode){const created=d.courses.find(x=>x.code===pendingCourseCode);if(created)adminCourse=created.id;pendingCourseCode=null;}const cs=select(d.courses.map(c=>[c.id,c.name]),adminCourse);if(!cs.value&&d.courses.length)cs.value=d.courses[0].id;adminCourse=cs.value;rememberAdmin();cs.onchange=()=>run(async()=>{adminCourse=cs.value;await adminPanel()});const workspace=el('div',undefined,'alnoor-course-workspace');workspace.append(el('h3','Course management'),el('p','Select a course to manage its availability and collections.','muted'),cs);p.append(workspace);const c=d.courses.find(x=>x.id===adminCourse);if(!c){view.append(p);return}const section=el('input');section.placeholder='New collection name';workspace.append(add(el('div',undefined,'bar'),button(c.active?'Archive course':'Restore course',async()=>{if(await smartConfirm(c.active?'Archive '+c.name+'? Students will lose access until it is restored.':'Restore '+c.name+'? Existing permissions will apply.',{title:c.active?'Archive course?':'Restore course?',kind:c.active?'warning':'confirm',confirmText:c.active?'Archive course':'Restore course'})){await api('course-edit',{course:c.id,name:c.name,active:!c.active});await adminPanel()}}),button('Rename course',async()=>{const n=await smartPrompt('Course name',c.name);if(n){await api('course-edit',{course:c.id,name:n,active:c.active});await adminPanel()}}),section,button('Create collection',async()=>{await api('section-create',{course:c.id,name:section.value});await adminPanel()})));if(d.owner&&!c.active)workspace.append(button('Delete empty course permanently',async()=>{if(await smartDelete('Permanently delete archived course '+c.name+'? Only empty unassigned courses can be deleted. Type DELETE to confirm.')!=='DELETE')return;await api('course-delete-empty',{course:c.id,confirm:'DELETE'});adminCourse=null;await adminPanel()}));const l=await api('library',{course:c.id});mountLibraryTools({p,l,d,c,el,add,button,check,select,api,adminPanel});p.append(el('h3','Individual course permissions'));const studentBox=el('div',undefined,'student-search-box');p.append(studentBox,el('h3','Class group assignment'));mountStudentSearch(studentBox,c.id);for(const g of d.classes){const a=d.groups.find(x=>x.class_id===g.id&&x.course_id===c.id);const central=c.dgt_language_policy===true&&d.settings.dgt_language_enforced===true;const v={enabled:!!a,en:a?.en??false,es:a?.es??true};p.append(add(el('div',undefined,'bar'),el('span',g.name),check('Assigned',v.enabled,x=>v.enabled=x),...(central?[el('span','Account language','muted')]:[check('English',v.en,x=>v.en=x),check('Spanish',v.es,x=>v.es=x)]),button('Save',async()=>{await api('group',{class:g.id,course:c.id,...v});await adminPanel()})))}p.append(el('h3','History'),button('Export course results CSV (latest 1000)',async()=>{const {rows}=await api('history',{course:c.id});const keys=['user_id','test_id','score','total','passed','seconds','finished_at'];const blob=new Blob([keys.join(',')+'\n'+rows.map(r=>keys.map(k=>JSON.stringify(r[k]??'')).join(',')).join('\n')],{type:'text/csv'});const a=el('a');a.href=URL.createObjectURL(blob);a.download='learning-history.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}));if(d.owner){const date=el('input');date.type='date';p.append(add(el('div',undefined,'bar'),date,button('Delete course history before date',async()=>{if(!date.value)throw Error('Select cutoff date');const before=new Date(date.value+'T00:00:00').toISOString();const preview=await api('cleanup-preview',{before,course:c.id});if(await smartDelete('Permanently delete '+preview.deleted+' completed learning attempts before this date? Type DELETE to confirm.')!=='DELETE')return;const r=await api('cleanup',{before,course:c.id,confirm:'DELETE'});await smartNotice('Deleted '+r.deleted+' records',{kind:'success'});await adminPanel()})))}view.append(p)}
$('roadmap').onclick=()=>run(async()=>{const a=await api('home');if(!a.teacher)throw Error('Administrator required');if(attempt&&!attempt.result&&!await smartConfirm('Leave this attempt?',{kind:'warning',confirmText:'Leave attempt'}))return;forgetAdmin();clear();mountRoadmap(view,resumeUser);});$('export-manager').onclick=()=>run(()=>openExportManager(api));$('editor').onclick=()=>run(()=>editorForAttempt(attempt));$('home').onclick=()=>run(home);$('admin').onclick=()=>run(adminPanel);$('logout').onclick=()=>run(async()=>{await security.logout();forgetAdmin();clear();resumeUser=null;$('nav').hidden=true;$('logout').hidden=true;$('login').hidden=false});$('login').querySelector('form').onsubmit=e=>{e.preventDefault();run(async()=>{const f=new FormData(e.target);const r=await db.auth.signInWithPassword({email:f.get('email'),password:f.get('password')});if(r.error)throw r.error;e.target.reset();await security.authorize(r.data.session,true);await boot(r.data.session)})};run(async()=>{const {data:{session}}=await db.auth.getSession();if(session){$('login').hidden=false;await security.authorize(session);await boot(session);}else {forgetResume();$('login').hidden=false}});

setInterval(()=>{if(!attempt||busy)return;const a=attempt;run(async()=>{try{const r=await api('question',{attempt:a.attempt.id,index:a.index});await verifyAttemptLanguages(a,r.permissions)}catch(e){if(attempt===a){clear();throw Error('Test access could not be verified. Return to My Courses.');}throw e;}})},60000);
