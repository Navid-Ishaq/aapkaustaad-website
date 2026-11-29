// AL-NOOR R4.12: native browser teaching studio; no recording or upload service.
export const DEFAULT_VIDEO='https://www.youtube.com/watch?v=ffoADmjy0dw&t=24s';
export const LANGS=['en','es'];
export const langLabel=l=>l==='en'?'English':'Español';
export function youtubeId(value){
 try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port)return '';const h=u.hostname;let id=h==='youtu.be'?u.pathname.slice(1):['youtube.com','www.youtube.com','m.youtube.com'].includes(h)?(u.pathname==='/watch'?u.searchParams.get('v'):(/^\/(shorts|live)\//.test(u.pathname)?u.pathname.split('/')[2]:'')):'';return /^[A-Za-z0-9_-]{11}$/.test(id||'')?id:'';}catch{return '';}
}
export const available=(q,l)=>!!q?.[l]?.trim()&&Array.isArray(q.opts)&&q.opts.every(o=>!!o[l==='es'?0:1]?.trim());
export const dedicated=v=>typeof v==='string'&&!!youtubeId(v)&&youtubeId(v)!==youtubeId(DEFAULT_VIDEO);
export function videoInfo(q,l){const raw=q?.['youtube_'+l];return {done:dedicated(raw),url:dedicated(raw)?raw:youtubeId(q?.youtube_url)?q.youtube_url:DEFAULT_VIDEO};}
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x;};
const btn=(s,fn,cls)=>{const b=el('button',s,cls);b.type='button';b.addEventListener('click',fn);return b;};
const add=(p,...xs)=>{p.append(...xs);return p;};
export function studentVideoLinks(panel,q,a){
 if(!(a.mode==='practice'||a.result))return;
 const row=el('div',undefined,'video-student-row');
 for(const l of LANGS){if(!a.permissions?.[l]||!a[l]||!available(q,l))continue;const v=videoInfo(q,l);const link=el('a',l==='en'?'▶ YouTube English':'▶ YouTube Español','video-language-link video-'+l);link.href=v.url;link.target='_blank';link.rel='noopener noreferrer';link.title=v.done?'Watch teacher-confirmed explanation':'Watch available video · dedicated explanation pending';const group=add(el('span',undefined,'video-link-group'),link);if(!v.done)group.append(el('span','Pending','video-pending'));row.append(group);}
 if(row.childElementCount)panel.append(row);
}
export function studioButtons(q,open){const row=el('div',undefined,'video-studio-buttons');for(const l of LANGS)if(available(q,l))row.append(btn('▣ Create '+(l==='en'?'English':'Spanish')+' Video',()=>open(l),'video-create video-'+l));return row;}
export function openTeachingStudio(record,lang){
 const q=record.question;if(!LANGS.includes(lang)||!available(q,lang))throw Error('This question is not available in the selected language.');
 if(document.getElementById('alnoor-video-studio'))return;
 const en=lang==='en',tr=(a,b)=>en?a:b,idx=en?1:0;
 const d=el('dialog',undefined,'alnoor-studio');d.id='alnoor-video-studio';d.setAttribute('aria-label',tr('Teaching studio','Estudio docente'));
 const shell=el('div',undefined,'studio-shell'),tools=el('div',undefined,'studio-tools'),stage=el('div',undefined,'studio-stage'),lesson=el('div',undefined,'studio-lesson'),outro=el('div',undefined,'studio-outro');outro.hidden=true;
 let size=26,showAnswer=false,showReference=false,showOutro=false,imageRight=true;
 const slider=el('input');slider.type='range';slider.min='14';slider.max='40';slider.value=String(size);slider.setAttribute('aria-label',tr('Font size','Tamaño de letra'));const sizeText=el('span',size+'px');
 function resize(n){size=Math.max(14,Math.min(40,Number(n)));stage.style.setProperty('--studio-font',size+'px');slider.value=String(size);sizeText.textContent=size+'px';}
 slider.oninput=()=>resize(slider.value);
 const logo=()=>{const im=el('img');im.src='../logo.png';im.alt='AL-NOOR';return im;};
 const brand=add(el('div',undefined,'studio-brand'),logo(),add(el('div'),el('strong','AL-NOOR Asian Educational Centre'),el('small','Aapka Ustaad · Learning Platform')));
 const grid=el('div',undefined,'studio-question-grid'),main=el('div',undefined,'studio-main'),pics=el('div',undefined,'studio-images');
 main.append(el('h1',q[lang],'studio-question'));
 const answers=el('div',undefined,'studio-options');q.opts.forEach((o,i)=>answers.append(add(el('div',undefined,'studio-option'),el('strong',String.fromCharCode(65+i)+'.'),el('span',o[idx]),el('span','✓','studio-tick'))));main.append(answers);
 for(const src of record.previews?.imgs||[]){const im=el('img');im.src=src;im.alt=tr('Question image','Imagen de la pregunta');pics.append(im);}
 const reference=el('section',undefined,'studio-reference');reference.hidden=true;reference.append(el('h2',tr('Reference','Referencia')));
 if(q.feedback_text?.trim())reference.append(el('p',q.feedback_text,'studio-reference-text'));
 for(const src of record.previews?.refs||[]){const im=el('img');im.src=src;im.alt=tr('Reference image','Imagen de referencia');reference.append(im);}
 const hasRef=!!(q.feedback_text?.trim()||record.previews?.refs?.length);
 const refButton=btn(tr('ⓘ Reference','ⓘ Referencia'),()=>{showReference=!showReference;reference.hidden=!showReference;refButton.setAttribute('aria-expanded',String(showReference));if(showReference)reference.scrollIntoView({block:'nearest'});},'studio-ref-button');refButton.setAttribute('aria-expanded','false');if(hasRef)(pics.childElementCount?pics:main).append(refButton);
 grid.append(main);if(pics.childElementCount)grid.append(pics);grid.classList.toggle('studio-side',imageRight&&pics.childElementCount>0);
 lesson.append(brand,grid,reference,el('footer','www.aapkaustaad.com','studio-footer'));
 const reveal=btn(tr('Reveal answer','Mostrar respuesta'),()=>{showAnswer=!showAnswer;[...answers.children].forEach((node,i)=>node.classList.toggle('studio-correct',showAnswer&&i===q.correct));reveal.textContent=showAnswer?tr('Hide answer','Ocultar respuesta'):tr('Reveal answer','Mostrar respuesta');});
 const position=btn(tr('Image: right','Imagen: derecha'),()=>{imageRight=!imageRight;grid.classList.toggle('studio-side',imageRight&&pics.childElementCount>0);position.textContent=imageRight?tr('Image: right','Imagen: derecha'):tr('Image: below','Imagen: debajo');});if(!record.previews?.imgs?.length)position.hidden=true;
 outro.append(logo(),el('h1','AL-NOOR'),el('h2','Asian Educational Centre'),el('h2',tr('Learn. Practice. Succeed.','Aprende. Practica. Supera.')),el('p',tr('Register on our learning platform to practise more examination questions and join our classes.','Regístrate en nuestra plataforma para practicar más preguntas de examen y participar en nuestras clases.')),el('p',tr('Online practice tests · Video explanations · Teacher-led classes','Tests de práctica online · Vídeos explicativos · Clases con profesores')),el('strong','www.aapkaustaad.com','studio-outro-url'),el('p','Aapka Ustaad · '+tr('Your Learning Partner','Tu compañero de aprendizaje')));
 const outroButton=btn(tr('Show outro','Mostrar cierre'),()=>{showOutro=!showOutro;lesson.hidden=showOutro;outro.hidden=!showOutro;outroButton.textContent=showOutro?tr('Back to question','Volver a la pregunta'):tr('Show outro','Mostrar cierre');stage.scrollTop=0;});
 const full=btn(tr('Full screen','Pantalla completa'),async()=>{try{if(document.fullscreenElement===shell)await document.exitFullscreen();else if(shell.requestFullscreen)await shell.requestFullscreen();}catch{/* viewport-sized dialog remains usable */}});
 if(!shell.requestFullscreen)full.hidden=true;
 const hide=btn(tr('Hide tools (H)','Ocultar controles (H)'),()=>tools.hidden=true);
 const close=btn(tr('Close studio','Cerrar estudio'),()=>d.close());
 const handleKey=e=>{if(e.key.toLowerCase()==='h'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&e.target!==slider){e.preventDefault();tools.hidden=!tools.hidden;}};
 tools.append(el('span',tr('Font','Letra')),btn('−',()=>resize(size-2)),slider,btn('+',()=>resize(size+2)),sizeText,position,reveal,outroButton,full,hide,close);
 stage.append(lesson,outro);shell.append(tools,stage);d.append(shell);document.body.append(d);d.addEventListener('keydown',handleKey);d.addEventListener('close',()=>{if(document.fullscreenElement===shell)document.exitFullscreen().catch(()=>{});d.remove();},{once:true});d.showModal();resize(size);return d;
}
