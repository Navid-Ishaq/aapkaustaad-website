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
 const q=model.question,mode=model.mode==='E'?'E':model.mode==='V'?'V':'MCQ',langs=['es','en'].filter(l=>model.languages[l]&&clean(q[l])&&q.opts?.every(o=>clean(o[l==='es'?0:1])));if(!langs.length)return;
 const dialog=el('dialog',null,'aln-listen-studio');dialog.setAttribute('aria-label','Smart MCQ Learning Studio');
 const stage=el('div',null,'aln-listen-stage'),top=el('div',null,'aln-listen-top'),body=el('div',null,'aln-listen-body'),foot=el('div',null,'aln-listen-foot');
 const status=el('div','Ready','aln-listen-status');status.setAttribute('role','status');
 const select=el('select');select.setAttribute('aria-label','Original question language');for(const l of langs){const o=el('option',l==='es'?'Español':'English');o.value=l;select.append(o);}if(langs.includes(prefs.original))select.value=prefs.original;
 const headline=el('div',`AL-NOOR · Smart MCQ Studio | Question ${model.index+1} / ${model.total}`,'aln-listen-title');
 const closeBtn=btn('Close ×',()=>close()),fullBtn=btn('Full screen',()=>full());top.append(headline,select,fullBtn,closeBtn);
 const play=btn('▶ Play / Restart',()=>start()),pause=btn('Pause',()=>togglePause()),stop=btn('■ Stop',()=>halt('Stopped'));foot.append(play,pause,stop,status);stage.append(top,body,foot);dialog.append(stage);
 const previousFull=document.fullscreenElement; (previousFull||document.body).append(dialog);
 let closed=false,ownFull=false,token=0,timer=null,activeNode=null,items=[],round=0,index=0,playing=false,paused=false,utterance=null,correct=model.correct,sections=[],currentSection=null,stageName='';
 const alive=()=>!closed&&panel.isConnected&&model.active();
 const obs=new MutationObserver(()=>{if(!alive())close();});
 const onFull=()=>{if(document.fullscreenElement===stage)ownFull=true;else if(ownFull){ownFull=false;close();}else if(previousFull&&!document.fullscreenElement)close();};
 function full(){if(document.fullscreenElement===stage||previousFull)return;try{const p=stage.requestFullscreen?.();p?.then(()=>{if(closed&&document.fullscreenElement===stage)document.exitFullscreen().catch(()=>{});}).catch(()=>{});}catch{}}
 function unmark(){activeNode?.classList.remove('aln-speaking');activeNode=null;}
 function halt(message){token++;clearTimeout(timer);timer=null;if(playing||paused)try{synth?.cancel();}catch{}playing=false;paused=false;utterance=null;unmark();pause.textContent='Pause';status.textContent=message;}
 function close(){if(closed)return;closed=true;halt('Closed');obs.disconnect();document.removeEventListener('fullscreenchange',onFull);if(document.fullscreenElement===stage)document.exitFullscreen?.().catch(()=>{});if(dialog.open)dialog.close();dialog.remove();if(current?.close===close)current=null;}
 function line(parent,text,lang,spoken=text){if(!text)return null;const n=el('div',text,'aln-listen-line');n.lang=lang==='ur'?'ur':lang==='roman'?'ur-Latn':lang;if(lang==='ur')n.dir='rtl';if(lang==='roman')n.classList.add('aln-roman');parent.append(n);if(lang!=='roman')items.push({node:n,lang,text:spoken});return n;}
 function appendAnswer(text,lesson,lang){const c=lesson.correct;if(c===null||text.querySelector('.aln-listen-answer'))return;const r=lesson.rows[c+1],answer=el('section',null,'aln-listen-answer');answer.hidden=true;const label=lang==='es'?`La respuesta correcta es la opción ${letters[c]}.`:`The correct answer is option ${letters[c]}.`;line(answer,label,lang);line(answer,r.original,lang);if(r.ur){line(answer,`صحیح جواب آپشن ${urLetters[c]} ہے۔`,'ur');line(answer,r.ur,'ur');}line(answer,r.roman,'roman');for(const item of items)if(answer.contains(item.node))item.reveal=answer;text.querySelector('.aln-answer-note')?.remove();text.append(answer);}
 function draw(){items=[];sections=[];currentSection=null;body.replaceChildren();const lang=select.value,lesson=makeLesson(q,lang,correct,model.allowTeaching);const grid=el('div',null,'aln-listen-grid'),text=el('div',null,'aln-listen-text'),media=el('div',null,'aln-listen-media');
  lesson.rows.forEach((r,j)=>{const card=el('section',null,'aln-listen-card');const prefix=j?`${letters[j-1]} — `:'';line(card,prefix+r.original,lang,j?optionLabel(lang,j-1)+' '+r.original:r.original);line(card,r.ur,'ur',j?`آپشن ${urLetters[j-1]}۔ ${r.ur}`:r.ur);line(card,r.roman,'roman');text.append(card);});
  if(!lesson.rows[0].ur&&!lesson.rows[0].roman)text.append(el('p','Stored translations are not available for this question.','aln-listen-note'));
  if(lesson.correct!==null)appendAnswer(text,lesson,lang);
  else text.append(el('p','Correct answer is not available in this learning view.','aln-listen-note aln-answer-note'));
  for(const src of q.imgs||[]){if(typeof src!=='string')continue;const img=el('img');img.alt='Original MCQ image';img.src=src;const frame=el('div',null,'aln-listen-image-frame');frame.append(el('div','AL-NOOR Language Academy','aln-listen-image-brand'),img,el('div','AL-Noor Visual · AapKaUstaad.com','aln-listen-image-brand'));media.append(frame);}grid.append(text);if(media.childElementCount)grid.append(media);else grid.classList.add('aln-no-media');body.append(grid);
  const count=n=>Math.max(1,Math.min(20,Math.floor(Number(n)||1)));
  const mcqItems=items.slice();sections.push(grid);for(const x of mcqItems)x.section=grid;
  const queue=[];const repeat=(arr,n)=>{for(let j=0;j<count(n);j++)for(const [i,x] of arr.entries())queue.push({...x,reset:i===0});};
  if(mode==='MCQ')repeat(mcqItems,prefs.repeat);
  const t=model.allowTeaching?q.teaching:null;
  const canExplain=!!model.allowExplanation&&Array.isArray(t?.urdu?.explanation)&&t.urdu.explanation.length===3&&t.urdu.explanation.every(clean)&&clean(t.urdu.remember);
  if((mode==='E'||mode==='MCQ'&&prefs.includeExp!==false)&&canExplain){
   items=[];const e=el('section',null,'aln-cycle-section');e.dataset.stage='Explanation';const h=el('div',null,'aln-cycle-heading');line(h,clean(t.urdu.title),'roman');line(h,clean(t.roman?.title),'roman');e.append(h);
   const card=el('div',null,'aln-listen-card');line(card,'اب اس سوال کو سمجھتے ہیں۔','ur');t.urdu.explanation.forEach((v,i)=>{line(card,v,'ur');line(card,clean(t.roman?.explanation?.[i]),'roman');});line(card,t.urdu.remember,'ur');line(card,clean(t.roman?.remember),'roman');e.append(card);body.append(e);sections.push(e);for(const x of items)x.section=e;repeat(items,prefs.expRepeat);
  }
  const rows=Array.isArray(t?.vocabulary)?t.vocabulary.filter(r=>Array.isArray(r)&&r.length===4&&clean(r[lang==='en'?0:1])&&clean(r[3])):[];
  if((mode==='V'||mode==='MCQ'&&prefs.includeVocab!==false)&&rows.length){
   const v=el('section',null,'aln-cycle-section');v.dataset.stage='Vocabulary';v.append(el('h2','Important Vocabulary · اہم الفاظ','aln-cycle-heading'));const table=el('div',null,'aln-vocab-table');
   const head=el('div',null,'aln-vocab-row aln-vocab-head');for(const label of [lang==='en'?'English':'Español','Roman Urdu','اردو'])head.append(el('div',label));table.append(head);
   const ord=lang==='en'?['First','Second','Third','Fourth','Fifth','Sixth','Seventh','Eighth','Ninth','Tenth']:['Primera','Segunda','Tercera','Cuarta','Quinta','Sexta','Séptima','Octava','Novena','Décima'];
   rows.forEach((r,i)=>{items=[];const row=el('div',null,'aln-vocab-row');const word=clean(r[lang==='en'?0:1]);const label=lang==='en'?(ord[i]?ord[i]+' word.':`Word ${i+1}.`):(ord[i]?ord[i]+' palabra.':`Palabra ${i+1}.`);line(row,word,lang,label+' '+word);line(row,clean(r[2]),'roman');line(row,clean(r[3]),'ur','اس کا مطلب ہے، '+clean(r[3]));table.append(row);for(const x of items)x.section=v;repeat(items,prefs.vocabRepeat);});v.append(table);body.append(v);sections.push(v);
  }
  grid.dataset.stage='MCQ';items=queue;for(const s of sections)s.hidden=true;
  if(!items.length){const empty=el('p','Stored content is unavailable in this authorised view.','aln-listen-note');body.append(empty);}
 }
 function next(run){if(run!==token||!alive()||!playing)return;if(paused){timer=setTimeout(()=>next(run),150);return;}if(index>=items.length){if(++round>=(mode==='MCQ'?Math.max(1,Math.min(20,Number(prefs.cycles)||1)):1)){halt('Completed');return;}index=0;body.querySelectorAll('.aln-listen-answer').forEach(n=>n.hidden=true);}const item=items[index++];unmark();if(currentSection!==item.section){currentSection=item.section;for(const s of sections)s.hidden=s!==currentSection;body.scrollTop=0;}if(item.reset&&item.section.dataset.stage==='MCQ')body.querySelectorAll('.aln-listen-answer').forEach(n=>n.hidden=true);if(item.reveal)item.reveal.hidden=false;activeNode=item.node;if(prefs.highlight!==false)activeNode.classList.add('aln-speaking');activeNode.scrollIntoView({block:'nearest',behavior:'smooth'});status.textContent=`${item.section.dataset.stage} · Cycle ${round+1} · ${index}/${items.length}`;headline.textContent=`AL-NOOR · ${item.section.dataset.stage} Studio | Question ${model.index+1} / ${model.total}`;
  const u=new SpeechSynthesisUtterance(item.text),v=voice(item.lang);utterance=u;u.lang=v?.lang||locales[item.lang];if(v)u.voice=v;u.rate=Number(prefs.rate)||0.9;u.onend=()=>{if(run===token){utterance=null;timer=setTimeout(()=>next(run),180);}};u.onerror=e=>{if(run===token)halt('Speech unavailable: '+(e.error||item.lang)+'. Press Play to retry.');};try{synth.speak(u);}catch{halt('Speech unavailable');}
 }
 function start(){halt('Ready');if(!alive())return close();draw();if(!items.length){status.textContent='Content unavailable';return;}if(!synth||!window.SpeechSynthesisUtterance){status.textContent='Speech synthesis unavailable';return;}index=0;round=0;playing=true;const run=++token;next(run);}
 function togglePause(){if(!playing)return;paused=!paused;try{paused?synth.pause():synth.resume();}catch{}pause.textContent=paused?'Resume':'Pause';status.textContent=paused?'Paused':'Playing';}
 select.onchange=()=>start();dialog.addEventListener('cancel',e=>{e.preventDefault();close();});dialog.addEventListener('close',close,{once:true});document.addEventListener('fullscreenchange',onFull);current={close};
 obs.observe(document.getElementById('view')||document.body,{childList:true,subtree:true});dialog.showModal();full();
 if(mode==='MCQ'&&correct==null&&model.resolveAnswer){status.textContent='Preparing authorised answer…';const pending=token;Promise.resolve().then(model.resolveAnswer).then(value=>{if(alive()&&Number.isInteger(value)&&value>=0&&value<q.opts.length)correct=value;}).catch(()=>{}).finally(()=>{if(alive()&&token===pending)start();});}else start();
}