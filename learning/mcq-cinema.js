import {mountTeachingModes,teachingModes} from './teaching-modes.js?v=4195-vocabno1';
import {openTeachingReference} from './smart-teaching.js?v=4195-vocabno1';
import {brandVisualImage} from './visual-studio.js?v=41942';
export const palette=['#004951','#a92734','#510798','#1429b4','#075326','#a93508','#90065c','#00636f','#213c70','#633954','#355645','#473d87','#165b88','#744326','#244e55','#56335e','#304c82','#803644','#32613b','#663d17','#345b79','#6c286b','#203d57','#5b4931','#28645c','#593753','#374775','#783526','#31514b','#452d65'];
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
let current;
export function closeMcqCinema(){if(current?.open)current.close();}
export function openMcqCinema({total,start,load,active,languages,title,teacher,exportRecord,resolveAnswer}){
 if(current?.open||!active())return;
 const d=el('dialog',undefined,'mcq-cinema');current=d;d.setAttribute('aria-label','MCQ Cinema');
 const tools=el('div',undefined,'cinema-tools'),stage=el('div',undefined,'cinema-stage'),status=el('p',undefined,'cinema-status');status.setAttribute('role','status');
 const count=el('strong'),modes=el('div',undefined,'cinema-modes');let index=start,serial=0,loading=false,fs=false,scale=100;
 const btn=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b;};
 const prev=btn('← Previous',()=>show(index-1)),next=btn('Next →',()=>show(index+1));
 const close=btn('Close ×',()=>d.close()),full=btn('Full screen',async()=>{try{if(!document.fullscreenElement){await d.requestFullscreen();fs=true;}else if(fs)await document.exitFullscreen();}catch{status.textContent='Full screen unavailable; cinema remains open.';}});
 const hide=btn('Hide controls',()=>{d.classList.toggle('cinema-clean');hide.textContent=d.classList.contains('cinema-clean')?'Show controls':'Hide controls';});
 const slider=el('input');slider.type='range';slider.min=70;slider.max=140;slider.value=100;slider.setAttribute('aria-label','Cinema font size');slider.oninput=()=>{scale=Number(slider.value);stage.style.setProperty('--cinema-scale',scale/100);};
 tools.append(prev,count,next,full,hide,slider,close);d.append(tools,modes,status,stage);document.body.append(d);
 const guard=()=>d.open&&active();
 async function show(n){if(n<0||n>=total||!guard()||loading)return;loading=true;const ticket=++serial;prev.disabled=next.disabled=true;stage.replaceChildren();modes.replaceChildren();status.textContent='Loading authorized question…';try{const q=await load(n);if(!guard()||ticket!==serial||!q){if(d.open)d.close();return;}index=n;count.textContent=`${n+1} / ${total}`;stage.style.background=palette[n%palette.length];stage.style.setProperty('--cinema-scale',scale/100);const heading=el('div',undefined,'cinema-question'),normal=el('div',undefined,'cinema-normal'),left=el('div'),pics=el('div',undefined,'cinema-images'),alternate=el('div');const titleBar=el('div',`${title} · MCQ ${n+1}`,'cinema-brand');stage.append(titleBar,normal,alternate);normal.append(left,pics);left.append(heading);for(const [key,allowed] of Object.entries(languages)){if(allowed&&q[key])heading.append(el('div',q[key]));}const opts=q.opts.map((o,j)=>{const box=el('div',undefined,'cinema-option');if(languages.es&&o[0])box.append(el('div',`${String.fromCharCode(65+j)} — ${o[0]}`));if(languages.en&&o[1])box.append(el('div',`${String.fromCharCode(65+j)} — ${o[1]}`));left.append(box);return box;});for(const src of [...(q.imgs||[]),...(q.learning_imgs||[]),...(q.refs||[])]){const img=el('img');img.alt='Original MCQ image';img.src=src;pics.append(brandVisualImage(img));}if(!pics.childElementCount)pics.hidden=true;
 let answer=Number.isInteger(q.correct)?q.correct:null;
 let checking=false;
 const paintSelection=(selected)=>{
  opts.forEach((box,j)=>{
   box.classList.remove('cinema-answer','cinema-wrong');
   box.classList.toggle('cinema-answer',j===answer);
   box.classList.toggle('cinema-wrong',j===selected&&j!==answer);
   box.setAttribute('aria-pressed',String(j===selected));
   const previous=box.querySelector('.cinema-feedback');
   if(previous)previous.remove();
   if(j===answer||j===selected){
    box.append(el('div',j===answer?'Correct answer':'Wrong answer','cinema-feedback'));
   }
  });
 };
 const selectAnswer=async selected=>{
  if(checking||loading||!guard()||ticket!==serial)return;
  checking=true;
  try{
   if(answer===null){
    status.textContent='Checking answer...';
    const verified=await resolveAnswer(n,q);
    if(!guard()||ticket!==serial)return;
    if(!Number.isInteger(verified)||verified<0||verified>=opts.length)throw Error('Correct answer unavailable');
    answer=verified;
   }
   if(!guard()||ticket!==serial)return;
   paintSelection(selected);
   status.textContent=selected===answer?'Correct answer':'Wrong answer';
  }catch(e){
   if(guard()&&ticket===serial)status.textContent=e.message||'Answer unavailable';
  }finally{checking=false;}
 };
 opts.forEach((box,j)=>{
  box.setAttribute('role','button');
  box.setAttribute('tabindex','0');
  box.setAttribute('aria-pressed','false');
  box.onclick=()=>{
   if(!window.getSelection()?.toString().trim())selectAnswer(j);
  };
  box.onkeydown=e=>{
   if(e.key==='Enter'||e.key===' '){
    e.preventDefault();
    selectAnswer(j);
   }
  };
 });if(answer!==null){let shown=false;modes.append(btn('A · Answer',()=>{shown=!shown;opts[answer]?.classList.toggle('cinema-answer',shown);}));}
 if(teachingModes(q).T){mountTeachingModes({q,controls:modes,question:heading,options:opts,normal,alternate,allowExplanation:teacher||answer!==null,positionKey:'cinema',flashLanguages:languages});for(const [key,label] of [['roman','R'],['urdu','U']])modes.append(btn(label,()=>openTeachingReference(q,key,{showAnswer:answer!==null})));}
 else alternate.hidden=true;stage.append(el('div','AL-NOOR Language Academy · AapKaUstaad.com','cinema-brand'));status.textContent='';}catch(e){if(guard())status.textContent=e.message||'Question unavailable';}finally{loading=false;prev.disabled=index===0;next.disabled=index===total-1;}}
 if(teacher&&exportRecord){const exp=btn('Admin · PDF / PPTX',async()=>{exp.disabled=true;try{const {exportCinema}=await import('./cinema-export.js?v=1');await exportCinema(exportRecord,guard,status);}catch(e){status.textContent=e.message;}finally{exp.disabled=false;}});tools.append(exp);}
 d.addEventListener('keydown',e=>{if(e.target.closest('input,button,select,textarea'))return;if(e.key==='ArrowRight'){e.preventDefault();show(index+1);}if(e.key==='ArrowLeft'){e.preventDefault();show(index-1);}});
 d.addEventListener('close',()=>{serial++;if(fs&&document.fullscreenElement===d)document.exitFullscreen().catch(()=>{});d.remove();if(current===d)current=null;},{once:true});d.showModal();show(start);
}
