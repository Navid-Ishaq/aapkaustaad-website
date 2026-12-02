// R4.18.5: read-only vocabulary presentation, scoped keyboard navigation.
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
export function openVocabularyFlashcards(rows,languages,trigger){
 if(document.querySelector('.alnoor-word-flashcards[open]')||!Array.isArray(rows)||!rows.length||!rows.every(r=>Array.isArray(r)&&r.length===4&&r.every(v=>typeof v==='string'&&v.trim())))return;
 const fields=[['English','en','word-en',0],['Español','es','word-es',1],['Roman Urdu','ur-Latn','word-roman',2],['اردو','ur','word-urdu',3]].filter((f,i)=>i>1||languages[f[1]]===true);
 if(fields.length<3)return;
 const d=node('dialog',undefined,'alnoor-word-flashcards');d.setAttribute('aria-label','AL-NOOR vocabulary flashcards');
 const header=node('div',undefined,'word-flash-header'),title=node('strong','AL NOOR · Vocabulary Flashcards'),count=node('span');count.setAttribute('aria-live','polite');
 const btn=(label,fn,aria)=>{const b=node('button',label);b.type='button';b.setAttribute('aria-label',aria||label);b.onclick=fn;return b;};
 let index=0;
 const close=btn('✕',()=>d.close(),'Close flashcards');header.append(title,count,close);
 const content=node('div',undefined,'word-flash-content');
 const prev=btn('←',()=>move(-1),'Previous word'),next=btn('→',()=>move(1),'Next word');prev.className=next.className='word-flash-arrow';const navigation=node('div',undefined,'word-flash-navigation');navigation.append(prev,next);
 const footer=node('div',undefined,'word-flash-footer');footer.append(btn('Restart',()=>{index=0;paint();}),node('span','www.aapkaustaad.com'),btn('Close',()=>d.close()));
 const meter=node('progress');meter.max=rows.length;meter.setAttribute('aria-label','Vocabulary progress');
 d.append(header,content,meter,navigation,footer);
 function paint(){count.textContent=`Word ${index+1} / ${rows.length}`;meter.value=index+1;prev.disabled=index===0;next.disabled=index===rows.length-1;content.replaceChildren();for(const [label,lang,cls,i] of fields){const block=node('div',undefined,'word-flash-entry'),word=node('div',rows[index][i],cls);word.lang=lang;word.dir=lang==='ur'?'rtl':'ltr';block.append(node('small',label),word);content.append(block);}}
 function move(delta){index=Math.max(0,Math.min(rows.length-1,index+delta));paint();}
 d.addEventListener('keydown',e=>{e.stopPropagation();if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();move(e.key==='ArrowUp'||e.key==='ArrowLeft'?-1:1);}else if(e.key==='Escape'){e.preventDefault();d.close();}});
 d.addEventListener('cancel',e=>{e.preventDefault();e.stopPropagation();d.close();});
 d.addEventListener('close',()=>{d.remove();if(trigger.isConnected)trigger.focus({preventScroll:true});},{once:true});
 const full=document.fullscreenElement,studio=trigger.closest('dialog');const host=full&&full.contains(trigger)&&full!==document.documentElement?full:studio||document.body;
 host.append(d);paint();try{d.showModal();close.focus({preventScroll:true});}catch(e){d.remove();throw e;}
}
