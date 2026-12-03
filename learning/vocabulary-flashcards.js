// R4.18.5: read-only vocabulary presentation, scoped keyboard navigation.
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
export function openVocabularyFlashcards(rows,languages,trigger){
 if(document.querySelector('.alnoor-word-flashcards[open]')||!Array.isArray(rows)||!rows.length||!rows.every(r=>Array.isArray(r)&&r.length===4&&r.every(v=>typeof v==='string')))return;
 const fields=[['English','en','word-en',0],['Español','es','word-es',1],['Roman Urdu','ur-Latn','word-roman',2],['اردو','ur','word-urdu',3]].filter((f,i)=>i>1||languages[f[1]]===true);
 if(fields.length<3||!rows.every(r=>fields.every(f=>r[f[3]].trim())))return;
 const d=node('dialog',undefined,'alnoor-word-flashcards');d.setAttribute('aria-label','AL-NOOR vocabulary flashcards');
 const header=node('div',undefined,'word-flash-header'),title=node('strong','AL NOOR · Vocabulary Flashcards'),count=node('span');count.setAttribute('aria-live','polite');
 const btn=(label,fn,aria)=>{const b=node('button',label);b.type='button';b.setAttribute('aria-label',aria||label);b.onclick=fn;return b;};
 let index=0,flipped=false,frontLanguage='both';
 const frontFields=fields.filter(f=>f[3]<2),backFields=fields.filter(f=>f[3]>=2);
 const langBar=node('div',undefined,'word-flash-languages');langBar.setAttribute('role','group');langBar.setAttribute('aria-label','Flashcard front language');
 const langButtons=new Map();
 if(frontFields.length===2){for(const [key,label] of [['en','English'],['es','Español'],['both','Both']]){const b=btn(label,()=>{frontLanguage=key;paint();});langButtons.set(key,b);langBar.append(b);}}else langBar.hidden=true;
 const close=btn('✕',()=>d.close(),'Close flashcards');header.append(title,count,close);
 const content=node('div',undefined,'word-flash-content');
 const card=btn('',()=>setFlipped(!flipped),'Reveal translation');card.className='word-flash-card';
 const inner=node('span',undefined,'word-flash-inner'),front=node('span',undefined,'word-flash-face word-flash-front'),back=node('span',undefined,'word-flash-face word-flash-back');inner.append(front,back);card.append(inner);content.append(card);
 function setFlipped(value){flipped=value;card.classList.toggle('is-flipped',flipped);front.setAttribute('aria-hidden',String(flipped));back.setAttribute('aria-hidden',String(!flipped));card.setAttribute('aria-label',flipped?'Show original vocabulary':'Reveal translation');}
 const prev=btn('←',()=>move(-1),'Previous word'),next=btn('→',()=>move(1),'Next word');prev.className=next.className='word-flash-arrow';const navigation=node('div',undefined,'word-flash-navigation');navigation.append(prev,next);
 const footer=node('div',undefined,'word-flash-footer');footer.append(btn('Restart',()=>{index=0;paint();}),node('span','www.aapkaustaad.com'),btn('Close',()=>d.close()));
 const meter=node('progress');meter.max=rows.length;meter.setAttribute('aria-label','Vocabulary progress');
 d.append(header,langBar,content,meter,navigation,footer);
 function paint(){count.textContent=`Word ${index+1} / ${rows.length}`;meter.value=index+1;prev.disabled=index===0;next.disabled=index===rows.length-1;
  card.classList.add('word-flash-reset');setFlipped(false);for(const [key,b] of langButtons)b.setAttribute('aria-pressed',String(key===frontLanguage));
  function face(target,items,hint){target.replaceChildren();for(const [label,lang,cls,i] of items){const block=node('span',undefined,'word-flash-entry'),word=node('span',rows[index][i],cls);word.lang=lang;word.dir=lang==='ur'?'rtl':'ltr';block.append(node('small',label),word);target.append(block);}target.append(node('span',hint,'word-flash-hint'));}
  face(front,frontFields.filter(f=>frontLanguage==='both'||f[1]===frontLanguage),'Touch to reveal translation');face(back,backFields,'Touch to see vocabulary');void inner.offsetWidth;card.classList.remove('word-flash-reset');}
 function move(delta){const focused=document.activeElement;index=Math.max(0,Math.min(rows.length-1,index+delta));paint();if((focused===prev&&prev.disabled)||(focused===next&&next.disabled))card.focus({preventScroll:true});}
 d.addEventListener('keydown',e=>{e.stopPropagation();if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();move(e.key==='ArrowUp'||e.key==='ArrowLeft'?-1:1);}else if(e.key==='Escape'){e.preventDefault();d.close();}});
 d.addEventListener('cancel',e=>{e.preventDefault();e.stopPropagation();d.close();});
 d.addEventListener('close',()=>{d.remove();if(trigger.isConnected)trigger.focus({preventScroll:true});},{once:true});
 const full=document.fullscreenElement,studio=trigger.closest('dialog');const host=full&&full.contains(trigger)&&full!==document.documentElement?full:studio||document.body;
 host.append(d);paint();try{d.showModal();close.focus({preventScroll:true});}catch(e){d.remove();throw e;}
}
