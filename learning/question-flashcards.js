import {brandVisualImage} from './visual-studio.js?v=41942';
// R4.18.10: read-only practice cards. Never call answer or finish here.
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
// Q-only display permutation. Keep source options and answer index immutable.
function recallOrder(q,previous){
 const n=q.opts.length;
 const options=q.opts.flat().join(' ');
 const text=[q.en,q.es,options].join(' ');
 // Preserve questions that explicitly depend on option labels or relative order.
 if(n<2||n>26||/\b(?:[abc]\s*(?:and|or|y|o|&|\/|,)\s*[abc]|(?:option|answer|statement|opci[oó]n|respuesta|afirmaci[oó]n|alternativa)\s+(?:[abc123]\b|[“"'(][abc123][”"')])|(?:figure|figura|image|imagen|sign|señal)\s+[abc]\b)/i.test(text)||/\b(?:above|below|previous|preceding|following|first|second|third|last|former|latter|both|all|none|anteriores?|posteriores?|siguientes?|primer[oa]s?|segund[oa]s?|tercer[oa]s?|[uú]ltim[oa]s?|amb[oa]s|ningun[oa]|tod[oa]s)\b/i.test(options)||q.opts.some(o=>o.some(t=>/^\s*[abc123]\s*[.)\-:]?\s*$/i.test(t||''))))return q;
 const choices=Array.from({length:n},(_,i)=>i).filter(i=>i!==previous);
 const target=choices[Math.floor(Math.random()*choices.length)];
 const order=Array.from({length:n},(_,i)=>i).filter(i=>i!==q.correct);
 for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
 order.splice(target,0,q.correct);
 return {...q,opts:order.map(i=>q.opts[i]),correct:target};
}
export function closeQuestionFlashcards(){const d=document.getElementById('alnoor-question-flashcards');if(d){if(d.open)d.close();d.remove();}}
export function openQuestionFlashcards({total,start,load,active,trigger,languages}){
 if(document.getElementById('alnoor-question-flashcards')||!active()||!Number.isInteger(total)||total<1)return;
 const d=node('dialog',undefined,'alnoor-question-flashcards');d.id='alnoor-question-flashcards';d.setAttribute('aria-label','AL-NOOR MCQ flashcards');
 const btn=(label,fn,aria)=>{const b=node('button',label);b.type='button';b.setAttribute('aria-label',aria||label);b.onclick=fn;return b;};
 let index=Math.max(0,Math.min(total-1,start)),serial=0,q=null,source=null,flipped=false,loading=false;
 const lastCorrect=new Map();
 function newRound(){q=recallOrder(source,lastCorrect.get(index));lastCorrect.set(index,q.correct);}
 const header=node('div',undefined,'qflash-header'),count=node('span');count.setAttribute('aria-live','polite');
 const close=()=>{serial++;closeQuestionFlashcards();};
 const x=btn('×',close,'Close MCQ flashcards');header.append(node('strong','AL NOOR · MCQ Flashcards'),count,x);
 const content=node('div',undefined,'qflash-content'),card=btn('',()=>{if(q&&!loading){if(flipped){flipped=false;newRound();}else flipped=true;paint();}},'Reveal correct answer');card.className='qflash-card';
 const message=node('p',undefined,'qflash-message');message.setAttribute('role','status');const retry=btn('Retry',()=>fetchCard(index));retry.hidden=true;
 content.append(message,retry,card);
 const meter=node('progress');meter.max=total;meter.setAttribute('aria-label','Question progress');
 const prev=btn('←',()=>move(-1),'Previous question'),next=btn('→',()=>move(1),'Next question');
 const nav=node('div',undefined,'qflash-nav');nav.append(prev,next);
 const footer=node('div',undefined,'qflash-footer');footer.append(btn('Restart',()=>fetchCard(0)),node('span','www.aapkaustaad.com'),btn('Close',close));
 d.append(header,content,meter,nav,footer);
 function state(){count.textContent=`Question ${index+1} / ${total}`;meter.value=index+1;prev.disabled=index===0||loading;next.disabled=index===total-1||loading;}
 function paint(){
  card.replaceChildren();card.hidden=!q;card.setAttribute('aria-pressed',String(flipped));card.setAttribute('aria-label',flipped?'Hide correct answer':'Reveal correct answer');if(!q)return;
  card.append(node('span',flipped?'ANSWER SIDE':'QUESTION SIDE','qflash-side'));
  const body=node('span',undefined,'qflash-body'),text=node('span',undefined,'qflash-text');
  const langs=[['es',0],['en',1]].filter(([l])=>languages[l]&&q[l]);
  const question=node('span',undefined,'qflash-question');for(const [l] of langs){const n=node('span',q[l],'qflash-'+l);n.lang=l;question.append(n);}text.append(question);
  q.opts.forEach((o,j)=>{const selected=flipped&&j===q.correct,option=node('span',undefined,'qflash-option'+(selected?' qflash-correct':''));for(const [l,k] of langs){const n=node('span',String.fromCharCode(65+j)+' — '+o[k],'qflash-'+l);n.lang=l;option.append(n);}if(selected)option.append(node('span','✓ Correct answer','qflash-mark'));text.append(option);});body.append(text);
  if(q.imgs?.length){const pics=node('span',undefined,'qflash-images');for(const src of q.imgs){const im=node('img');im.src=src;im.alt='Question image';pics.append(brandVisualImage(im));}body.append(pics);}card.append(body,node('span',flipped?'Touch to hide answer':'Touch to reveal correct answer','qflash-hint'));
  card.classList.remove('qflash-turn');void card.offsetWidth;card.classList.add('qflash-turn');
 }
 async function fetchCard(i){
  if(!active()||!d.open){close();return;}const token=++serial;index=i;q=null;source=null;flipped=false;loading=true;retry.hidden=true;message.textContent='Loading question…';paint();state();
  try{const data=await load(i);if(token!==serial||!d.open)return;if(!active()||!data){close();return;}if(!Array.isArray(data.opts)||!Number.isInteger(data.correct)||data.correct<0||data.correct>=data.opts.length||!((languages.en&&data.en)||(languages.es&&data.es)))throw Error('Question unavailable.');source=data;newRound();message.textContent='';paint();content.scrollTop=0;}
  catch(e){if(token!==serial||!d.open)return;if(!active()){close();return;}message.textContent=e.message||'Unable to load question.';retry.hidden=false;}
  finally{if(token===serial&&d.open){loading=false;state();}}
 }
 function move(delta){const i=index+delta;if(!loading&&i>=0&&i<total)fetchCard(i);}
 d.addEventListener('keydown',e=>{e.stopPropagation();if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();move(e.key==='ArrowLeft'?-1:1);}else if(e.key==='Escape'){e.preventDefault();close();}});
 d.addEventListener('cancel',e=>{e.preventDefault();close();});d.addEventListener('close',()=>{serial++;d.remove();if(trigger.isConnected)trigger.focus({preventScroll:true});},{once:true});
 const full=document.fullscreenElement;const host=full&&full!==document.documentElement&&full.contains(trigger)?full:trigger.closest('dialog')||document.body;host.append(d);try{d.showModal();x.focus();fetchCard(index);}catch(e){d.remove();throw e;}
}
