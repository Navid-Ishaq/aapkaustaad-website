// AL-NOOR V2: read-only, current-question studio. No API or attempt writes here.
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const btn=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b;};
const clean=x=>typeof x==='string'?x.trim():'';
const letters='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const urLetters=['اے','بی','سی','ڈی','ای','ایف','جی','ایچ','آئی','جے','کے','ایل','ایم','این','او','پی','کیو','آر','ایس','ٹی','یو','وی','ڈبلیو','ایکس','وائی','زیڈ'];
const ordinal={es:['Primera','Segunda','Tercera','Cuarta','Quinta'],en:['First','Second','Third','Fourth','Fifth']};
export function optionLabel(lang,i){const letter=letters[i];return lang==='es'?(ordinal.es[i]?`${ordinal.es[i]} opción, opción ${letter}.`:`Opción ${letter}.`):(ordinal.en[i]?`${ordinal.en[i]} option, option ${letter}.`:`Option ${letter}.`);}
export function makeLesson(q,lang,correct=null,allowTeaching=true){
 const col=lang==='es'?0:1, opts=Array.isArray(q.opts)?q.opts:[];
 const t=allowTeaching?q.teaching:null;
 const valid=k=>Array.isArray(t?.[k]?.options)&&t[k].options.length===opts.length?t[k]:null;
 const ur=valid('urdu'),roman=valid('roman');
 const rows=[{original:clean(q[lang]),ur:clean(ur?.question),roman:clean(roman?.question)}];
 opts.forEach((o,i)=>rows.push({original:clean(o?.[col]),ur:clean(ur?.options[i]),roman:clean(roman?.options[i])}));
 return {rows,correct:Number.isInteger(correct)&&correct>=0&&correct<opts.length?correct:null};
}
let current=null;
export function closeListeningStudio(){current?.close();}
export function openListeningStudio({panel,model,prefs,voice,locales,synth}){
 closeListeningStudio();if(!model?.active?.()||!panel.isConnected)return;
 const q=model.question,langs=['es','en'].filter(l=>model.languages[l]&&clean(q[l])&&q.opts?.every(o=>clean(o[l==='es'?0:1])));if(!langs.length)return;
 const dialog=el('dialog',null,'aln-listen-studio');dialog.setAttribute('aria-label','Smart MCQ Learning Studio');
 const stage=el('div',null,'aln-listen-stage'),top=el('div',null,'aln-listen-top'),body=el('div',null,'aln-listen-body'),foot=el('div',null,'aln-listen-foot');
 const status=el('div','Ready','aln-listen-status');status.setAttribute('role','status');
 const select=el('select');select.setAttribute('aria-label','Original question language');for(const l of langs){const o=el('option',l==='es'?'Español':'English');o.value=l;select.append(o);}if(langs.includes(prefs.original))select.value=prefs.original;
 const headline=el('div',`AL-NOOR · Smart MCQ Studio | Question ${model.index+1} / ${model.total}`,'aln-listen-title');
 const closeBtn=btn('Close ×',()=>close()),fullBtn=btn('Full screen',()=>full());top.append(headline,select,fullBtn,closeBtn);
 const play=btn('▶ Play / Restart',()=>start()),pause=btn('Pause',()=>togglePause()),stop=btn('■ Stop',()=>halt('Stopped'));foot.append(play,pause,stop,status);stage.append(top,body,foot);dialog.append(stage);
 const previousFull=document.fullscreenElement; (previousFull||document.body).append(dialog);
 let closed=false,ownFull=false,token=0,timer=null,activeNode=null,items=[],round=0,index=0,playing=false,paused=false,utterance=null,correct=model.correct;
 const alive=()=>!closed&&panel.isConnected&&model.active();
 const obs=new MutationObserver(()=>{if(!alive())close();});
 const onFull=()=>{if(document.fullscreenElement===stage)ownFull=true;else if(ownFull){ownFull=false;close();}else if(previousFull&&!document.fullscreenElement)close();};
 function full(){if(document.fullscreenElement===stage||previousFull)return;try{const p=stage.requestFullscreen?.();p?.then(()=>{if(closed&&document.fullscreenElement===stage)document.exitFullscreen().catch(()=>{});}).catch(()=>{});}catch{}}
 function unmark(){activeNode?.classList.remove('aln-speaking');activeNode=null;}
 function halt(message){token++;clearTimeout(timer);timer=null;if(playing||paused)try{synth?.cancel();}catch{}playing=false;paused=false;utterance=null;unmark();pause.textContent='Pause';status.textContent=message;}
 function close(){if(closed)return;closed=true;halt('Closed');obs.disconnect();document.removeEventListener('fullscreenchange',onFull);if(document.fullscreenElement===stage)document.exitFullscreen?.().catch(()=>{});if(dialog.open)dialog.close();dialog.remove();if(current?.close===close)current=null;}
 function line(parent,text,lang,spoken=text){if(!text)return null;const n=el('div',text,'aln-listen-line');n.lang=lang==='ur'?'ur':lang==='roman'?'ur-Latn':lang;if(lang==='ur')n.dir='rtl';if(lang==='roman')n.classList.add('aln-roman');parent.append(n);if(lang!=='roman')items.push({node:n,lang,text:spoken});return n;}
 function appendAnswer(text,lesson,lang){const c=lesson.correct;if(c===null||text.querySelector('.aln-listen-answer'))return;const r=lesson.rows[c+1],answer=el('section',null,'aln-listen-answer');answer.hidden=true;const label=lang==='es'?`La respuesta correcta es la opción ${letters[c]}.`:`The correct answer is option ${letters[c]}.`;line(answer,label,lang);line(answer,r.original,lang);if(r.ur){line(answer,`صحیح جواب آپشن ${urLetters[c]} ہے۔`,'ur');line(answer,r.ur,'ur');}line(answer,r.roman,'roman');for(const item of items)if(answer.contains(item.node))item.reveal=answer;text.querySelector('.aln-answer-note')?.remove();text.append(answer);}
 function draw(){items=[];body.replaceChildren();const lang=select.value,lesson=makeLesson(q,lang,correct,model.allowTeaching);const grid=el('div',null,'aln-listen-grid'),text=el('div',null,'aln-listen-text'),media=el('div',null,'aln-listen-media');
  lesson.rows.forEach((r,j)=>{const card=el('section',null,'aln-listen-card');const prefix=j?`${letters[j-1]} — `:'';line(card,prefix+r.original,lang,j?optionLabel(lang,j-1)+' '+r.original:r.original);line(card,r.ur,'ur',j?`آپشن ${urLetters[j-1]}۔ ${r.ur}`:r.ur);line(card,r.roman,'roman');text.append(card);});
  if(!lesson.rows[0].ur&&!lesson.rows[0].roman)text.append(el('p','Stored translations are not available for this question.','aln-listen-note'));
  if(lesson.correct!==null)appendAnswer(text,lesson,lang);
  else text.append(el('p','Correct answer is not available in this learning view.','aln-listen-note aln-answer-note'));
  for(const src of q.imgs||[]){if(typeof src!=='string')continue;const img=el('img');img.alt='Original MCQ image';img.src=src;const frame=el('div',null,'aln-listen-image-frame');frame.append(el('div','AL-NOOR Language Academy','aln-listen-image-brand'),img,el('div','AL-Noor Visual · AapKaUstaad.com','aln-listen-image-brand'));media.append(frame);}grid.append(text);if(media.childElementCount)grid.append(media);else grid.classList.add('aln-no-media');body.append(grid);
 }
 function next(run){if(run!==token||!alive()||!playing)return;if(paused){timer=setTimeout(()=>next(run),150);return;}if(index>=items.length){if(++round>=Math.max(1,Math.min(20,Number(prefs.repeat)||1))){halt('Completed');return;}index=0;body.querySelectorAll('.aln-listen-answer').forEach(n=>n.hidden=true);}const item=items[index++];unmark();if(item.reveal)item.reveal.hidden=false;activeNode=item.node;if(prefs.highlight!==false)activeNode.classList.add('aln-speaking');activeNode.scrollIntoView({block:'nearest',behavior:'smooth'});status.textContent=`Round ${round+1} · ${index}/${items.length}`;
  const u=new SpeechSynthesisUtterance(item.text),v=voice(item.lang);utterance=u;u.lang=v?.lang||locales[item.lang];if(v)u.voice=v;u.rate=Number(prefs.rate)||0.9;u.onend=()=>{if(run===token){utterance=null;timer=setTimeout(()=>next(run),180);}};u.onerror=e=>{if(run===token)halt('Speech unavailable: '+(e.error||item.lang)+'. Press Play to retry.');};try{synth.speak(u);}catch{halt('Speech unavailable');}
 }
 function start(){halt('Ready');if(!alive())return close();draw();if(!synth||!window.SpeechSynthesisUtterance){status.textContent='Speech synthesis unavailable';return;}index=0;round=0;playing=true;const run=++token;next(run);}
 function togglePause(){if(!playing)return;paused=!paused;try{paused?synth.pause():synth.resume();}catch{}pause.textContent=paused?'Resume':'Pause';status.textContent=paused?'Paused':'Playing';}
 select.onchange=()=>start();dialog.addEventListener('cancel',e=>{e.preventDefault();close();});dialog.addEventListener('close',close,{once:true});document.addEventListener('fullscreenchange',onFull);current={close};
 obs.observe(document.getElementById('view')||document.body,{childList:true,subtree:true});dialog.showModal();full();start();
 // Only teacher practice may resolve a missing answer using the existing authorised workflow.
 if(correct==null&&model.resolveAnswer){Promise.resolve().then(model.resolveAnswer).then(value=>{if(!alive()||!Number.isInteger(value)||value<0||value>=q.opts.length)return;correct=value;const lang=select.value;appendAnswer(body.querySelector('.aln-listen-text'),makeLesson(q,lang,correct,model.allowTeaching),lang);if(!playing)status.textContent='Answer ready · press Play to restart';}).catch(()=>{});}
}