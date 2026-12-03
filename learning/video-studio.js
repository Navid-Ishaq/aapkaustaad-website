import {brandVisualImage} from './visual-studio.js?v=41941';
import {mountTeachingModes} from './teaching-modes.js?v=41852';
import {openQuestionFlashcards,closeQuestionFlashcards} from './question-flashcards.js?v=41941';
import {renderTeaching} from './smart-teaching.js?v=4152';
import {medicineDemo} from './medicine-demo.js?v=4152';
// AL-NOOR R4.12: native browser teaching studio; no recording or upload service.
export const DEFAULT_VIDEO='https://www.youtube.com/watch?v=VEvhnd09QI4&t=2s';
export const PUNJABI_VIDEO='https://www.youtube.com/watch?v=Am6MuHrGX0E';
export const VIDEO_KEYS=['en','es','en_pa','es_pa'];
export const questionLang=l=>l.split('_')[0];
export const LANGS=['en','es'];
export const langLabel=l=>(questionLang(l)==='en'?'English':'Español')+(l.endsWith('_pa')?' / Punjabi':' / Urdu');
export function youtubeId(value){
 try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port)return '';const h=u.hostname;let id=h==='youtu.be'?u.pathname.slice(1):['youtube.com','www.youtube.com','m.youtube.com'].includes(h)?(u.pathname==='/watch'?u.searchParams.get('v'):(/^\/(shorts|live)\//.test(u.pathname)?u.pathname.split('/')[2]:'')):'';return /^[A-Za-z0-9_-]{11}$/.test(id||'')?id:'';}catch{return '';}
}
export const available=(q,l)=>!!q?.[questionLang(l)]?.trim()&&Array.isArray(q.opts)&&q.opts.every(o=>!!o[questionLang(l)==='es'?0:1]?.trim());
// Explicit language-specific links count as published; legacy fallback selection remains unchanged.
export const dedicated=v=>{if(typeof v!=='string'||!v.trim()||v.length>2048||/[\u0000-\u0020\u007f]/.test(v.trim()))return false;try{const u=new URL(v.trim());return /^https?:\/\//i.test(v.trim())&&!!u.hostname&&!u.username&&!u.password&&(u.protocol==='https:'||u.protocol==='http:');}catch{return false;}};
const legacyFallback=v=>typeof v==='string'&&!!youtubeId(v)&&!['ffoADmjy0dw','VEvhnd09QI4','Am6MuHrGX0E'].includes(youtubeId(v));
export function videoInfo(q,l){const raw=q?.['youtube_'+l];return {done:dedicated(raw),url:dedicated(raw)?raw:l.endsWith('_pa')?PUNJABI_VIDEO:legacyFallback(q?.youtube_url)?q.youtube_url:DEFAULT_VIDEO};}
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x;};
const btn=(s,fn,cls)=>{const b=el('button',s,cls);b.type='button';b.addEventListener('click',fn);return b;};
const add=(p,...xs)=>{p.append(...xs);return p;};
export function studentVideoLinks(panel,q,a){
 if(!(a.mode==='practice'||a.result))return;
 const row=el('div',undefined,'video-student-row');
 for(const l of VIDEO_KEYS){if(l.endsWith('_pa')&&a.punjabiVideos!==true)continue;if(!a.permissions?.[questionLang(l)]||!a[questionLang(l)]||!available(q,l))continue;const v=videoInfo(q,l);const link=el('a','▶ YouTube '+langLabel(l),'video-language-link video-'+questionLang(l));link.href=v.url;link.target='_blank';link.rel='noopener noreferrer';link.title=v.done?'Watch teacher-confirmed explanation':'Watch available video · dedicated explanation pending';const group=add(el('span',undefined,'video-link-group'),link);if(!v.done)group.append(el('span','Pending','video-pending'));row.append(group);}
 if(row.childElementCount)panel.append(row);
}
export function studioButtons(q,open){const row=el('div',undefined,'video-studio-buttons');for(const l of LANGS)if(available(q,l))row.append(btn('▣ Create '+(l==='en'?'English':'Español')+' / Urdu Video',()=>open(l),'video-create video-'+l));return row;}
export function questionToolbox(panel,tools,header){if(!tools.childElementCount)return;const toggle=btn('ⓘ',()=>{tools.hidden=!tools.hidden;toggle.setAttribute('aria-expanded',String(!tools.hidden));},'question-toolbox-toggle');toggle.title='Question toolbox';toggle.setAttribute('aria-label','Question toolbox');toggle.setAttribute('aria-expanded','false');tools.id=panel.id+'-toolbox';toggle.setAttribute('aria-controls',tools.id);tools.hidden=true;header.append(toggle);panel.append(tools);}
export function openTeachingStudio(record,lang,explanation,{cleanOnOpen=false}={}){
 const q=record.question;if(!LANGS.includes(lang)||!available(q,lang))throw Error('This question is not available in the selected language.');
 if(document.getElementById('alnoor-video-studio'))return;
 const en=lang==='en',tr=(a,b)=>en?a:b,idx=en?1:0;
 const d=el('dialog',undefined,'alnoor-studio');d.id='alnoor-video-studio';d.setAttribute('aria-label',tr('Teaching studio','Estudio docente')+(explanation==='pa'?' · Punjabi':explanation==='ur'?' · Urdu':''));
 const shell=el('div',undefined,'studio-shell'),tools=el('div',undefined,'studio-tools'),stage=el('div',undefined,'studio-stage'),lesson=el('div',undefined,'studio-lesson'),outro=el('div',undefined,'studio-outro');outro.hidden=true;
 let size=26,showAnswer=false,showReference=false,showOutro=false,imageRight=true,screen="Q",cleanMode=false;
 const slider=el('input');slider.type='range';slider.min='14';slider.max='40';slider.value=String(size);slider.setAttribute('aria-label',tr('Font size','Tamaño de letra'));const sizeText=el('span',size+'px');
 function resize(n){size=Math.max(14,Math.min(40,Number(n)));stage.style.setProperty('--studio-font',size+'px');slider.value=String(size);sizeText.textContent=size+'px';}
 slider.oninput=()=>resize(slider.value);
 const logo=()=>{const im=el('img');im.src='../logo.png';im.alt='AL-NOOR';return im;};
 const siteWordmark=()=>{const a=el('a',undefined,'studio-wordmark');a.href='https://www.aapkaustaad.com';a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label','www.aapkaustaad.com');for(const [s,c] of [['www.','domain'],['A','initial aap'],['ap','aap'],['K','initial ka'],['a','ka'],['U','initial ustaad'],['staad','ustaad'],['.com','domain']])a.append(el('span',s,c));return a;};
 const bannerText=el('strong'),banner=add(el('div',undefined,'studio-promo-banner'),bannerText);const urlBox=add(el('div',undefined,'studio-question-address'),siteWordmark());const brand=add(el('div',undefined,'studio-promotion'),urlBox,banner);
 const grid=el('div',undefined,'studio-question-grid'),main=el('div',undefined,'studio-main'),pics=el('div',undefined,'studio-images');
 const studioQuestion=el('h1',q[lang],'studio-question');main.append(studioQuestion);
 const answers=el('div',undefined,'studio-options');q.opts.forEach((o,i)=>answers.append(add(el('div',undefined,'studio-option'),el('strong',String.fromCharCode(65+i)+'.'),el('span',o[idx]),el('span','✓','studio-tick'))));main.append(answers);
 for(const src of record.previews?.imgs||[]){const im=el('img');im.src=src;im.alt=tr('Question image','Imagen de la pregunta');pics.append(brandVisualImage(im));}
 const reference=el('section',undefined,'studio-reference');reference.hidden=true;reference.append(el('h2',tr('Reference','Referencia')));
 if(q.feedback_text?.trim())reference.append(el('p',q.feedback_text,'studio-reference-text'));
 for(const src of record.previews?.refs||[]){const im=el('img');im.src=src;im.alt=tr('Reference image','Imagen de referencia');reference.append(brandVisualImage(im));}
 const hasRef=!!(q.feedback_text?.trim()||record.previews?.refs?.length);
 const refButton=btn(tr('ⓘ Reference','ⓘ Referencia'),()=>{showReference=!showReference;reference.hidden=!showReference;refButton.setAttribute('aria-expanded',String(showReference));if(showReference)reference.scrollIntoView({block:'nearest'});},'studio-ref-button');refButton.setAttribute('aria-expanded','false');if(hasRef)(pics.childElementCount?pics:main).append(refButton);
 const hasImages=!!record.previews?.imgs?.length;if(hasImages)pics.prepend(brand);else main.prepend(brand);
 grid.append(main);if(pics.childElementCount)grid.append(pics);grid.classList.toggle('studio-side',imageRight&&pics.childElementCount>0);
 lesson.append(grid,reference);
 grid.classList.add('tev-normal');
 const studioTevControls=el('div',undefined,'tev-studio-controls');
 const studioTevAlternate=el('div',undefined,'tev-alternate');studioTevAlternate.hidden=true;lesson.append(studioTevAlternate);
 const tev=mountTeachingModes({q,controls:studioTevControls,question:studioQuestion,options:[...answers.children],normal:grid,alternate:studioTevAlternate,buttonClass:'studio-quick-button',onMode:mode=>{const alternateMode=mode==='E'||mode==='V';reference.hidden=alternateMode||!showReference;if(alternateMode)studioTevAlternate.prepend(brand);else (hasImages?pics:main).prepend(brand);stage.scrollTop=0;}});
 studioTevControls.hidden=false;

 const reveal=btn(tr('Reveal answer','Mostrar respuesta'),()=>{showAnswer=!showAnswer;[...answers.children].forEach((node,i)=>node.classList.toggle('studio-correct',showAnswer&&i===q.correct));reveal.textContent=showAnswer?tr('Hide answer','Ocultar respuesta'):tr('Reveal answer','Mostrar respuesta');});
 const position=btn(tr('Image: right','Imagen: derecha'),()=>{imageRight=!imageRight;grid.classList.toggle('studio-side',imageRight&&pics.childElementCount>0);position.textContent=imageRight?tr('Image: right','Imagen: derecha'):tr('Image: below','Imagen: debajo');});if(!record.previews?.imgs?.length)position.hidden=true;
 const ur=(tag,text,cls)=>{const x=el(tag,text,cls);x.lang='ur';x.dir='rtl';return x;};
 const pair=(roman,urdu,cls)=>add(el('div',undefined,'studio-outro-pair '+cls),el('p',roman,'studio-roman'),ur('p',urdu,'studio-urdu'));
 const identity=add(el('div',undefined,'studio-outro-identity'),logo(),add(el('div'),el('strong','AL-NOOR Asian Educational Centre'),ur('p','النور ایشین ایجوکیشنل سینٹر','studio-urdu')));
 const registration=pair('Mazeed test questions aur online practice ke liye hamari website par register karein.','مزید ٹیسٹ کوئسچنز اور آن لائن پریکٹس کے لیے ہماری ویب سائٹ پر رجسٹر کریں۔','studio-outro-register');
 const actions=add(el('div',undefined,'studio-outro-actions'),...['▶ Subscribe','♥ Like','↗ Share'].map(x=>el('span',x)));
 const headline=registration;headline.classList.add('studio-outro-head','studio-registration-head');headline.replaceChildren(
 el('p','Want More Practice Tests?','studio-roman'),
 el('p','Register Now on Our Website','studio-roman'),
 ur('p','مزید ٹیسٹ کے لیے ہماری ویب سائٹ پر رجسٹر کریں۔','studio-urdu')
 );
 outro.append(headline,add(el('div',undefined,'studio-outro-address'),siteWordmark()),actions,pair('Seekhein. Practice Karein. Kamyab Hon.','سیکھیں۔ پریکٹس کریں۔ کامیاب ہوں۔','studio-outro-motto'),identity);
 const middle=el('section',undefined,'studio-middle studio-demo');middle.hidden=true;
 const demo=medicineDemo, demoHeader=add(el('div',undefined,'studio-demo-header'),el('strong','Discover Your Learning Facilities'));
 const demoButtons=el('div',undefined,'smart-actions');demoHeader.append(demoButtons);
 const demoVideos=el('div',undefined,'question-toolbox-body');demoVideos.hidden=true;
 const videoRow=el('div',undefined,'smart-video-grid');for(const l of VIDEO_KEYS){const v=videoInfo(demo,l),group=el('div'),link=el('a','▶ YouTube '+langLabel(l),'video-language-link video-'+questionLang(l));link.href=v.url;link.target='_blank';link.rel='noopener noreferrer';group.append(link,el('small',' · Sample link / dedicated video pending'));videoRow.append(group);}demoVideos.append(videoRow);
 const demoGrid=el('div',undefined,'studio-demo-grid');const demoMain=el('div'),demoPic=el('img');demoPic.src=new URL('./medicine-demo.jpg',import.meta.url).href;demoPic.alt='Hands holding medication blister packs';demoMain.append(el('h2',demo[lang]));demo.opts.forEach((o,i)=>demoMain.append(add(el('div',undefined,'studio-option'),el('strong',String.fromCharCode(65+i)+'.'),el('span',o[idx]))));demoGrid.append(demoMain,demoPic);
 const demoRef=renderTeaching(demo,{showAnswer:true,externalHeader:demoButtons,onToggle:active=>{demoGrid.hidden=!!active;stage.scrollTop=0;}});
 const info=btn('ⓘ',()=>{demoVideos.hidden=!demoVideos.hidden;info.setAttribute('aria-expanded',String(!demoVideos.hidden));},'smart-circle');info.title='Video explanations';info.setAttribute('aria-label',info.title);info.setAttribute('aria-expanded','false');demoButtons.append(info);
 middle.append(demoHeader,demoVideos,demoGrid,demoRef,add(el('div',undefined,'studio-outro-address'),siteWordmark()));
 function setScreen(next){if(next!=='Q')tev?.setMode('');studioTevControls.hidden=next!=='Q';screen=next;showOutro=next==='O';lesson.hidden=next!=='Q';outro.hidden=next!=='O';middle.hidden=next!=='M';if(next==='M'){demoVideos.hidden=true;info.setAttribute('aria-expanded','false');for(const b of demoButtons.querySelectorAll('[aria-pressed=true]'))b.click();}outroButton.textContent=showOutro?tr('Back to question','Volver a la pregunta'):tr('Show outro','Mostrar cierre');stage.scrollTop=0;syncQuick();}
 const outroButton=btn(tr('Show outro','Mostrar cierre'),()=>setScreen(showOutro?'Q':'O'));
 const full=btn(tr('Full screen','Pantalla completa'),async()=>{try{if(document.fullscreenElement===shell)await document.exitFullscreen();else if(shell.requestFullscreen)await shell.requestFullscreen();}catch{/* viewport-sized dialog remains usable */}});
 if(!shell.requestFullscreen)full.hidden=true;
 const quick=el('div',undefined,'studio-quick');quick.setAttribute('role','group');quick.setAttribute('aria-label',tr('Recording shortcuts','Atajos de grabación'));
 const quickButton=(letter,label,fn)=>{const x=btn(letter,fn,'studio-quick-button');x.title=label;x.setAttribute('aria-label',label);x.setAttribute('aria-keyshortcuts',letter);return x;};
 const display=quickButton('C',tr('Show / hide controls (C)','Mostrar / ocultar controles (C)'),()=>setToolsHidden(!tools.hidden));
 const answerQuick=quickButton('A',tr('Show / hide answer (A)','Mostrar / ocultar respuesta (A)'),()=>{if(screen==='Q'){if(tev?.mode==='E'||tev?.mode==='V')tev.setMode('');reveal.click();}syncQuick();});
 const outroQuick=quickButton('O',tr('Show outro (O)','Mostrar cierre (O)'),()=>setScreen('O'));
 const questionQuick=quickButton('Q','Clean recording (Q)',()=>{
 cleanMode=true;
 setMenu(false);
 toggleSettings(false);
 setToolsHidden(true);
 setScreen('Q');
 if(!document.fullscreenElement&&shell.requestFullscreen)
 shell.requestFullscreen().catch(()=>{});
 });
 const settingsQuick=quickButton('S',tr('Banner & outro settings (S)','Ajustes del banner y cierre (S)'),()=>toggleSettings(panel.hidden));
 const fullQuick=quickButton('F','Full screen (F)',()=>full.click());fullQuick.hidden=full.hidden;const middleQuick=quickButton('M','Middle demonstration (M)',()=>setScreen('M'));const menu=el('div',undefined,'studio-clean-menu');
 menu.hidden=true;
 const menuToggle=quickButton('ⓘ','Studio controls',()=>setMenu(menu.hidden));
 function setMenu(open){
 menu.hidden=!open;
 menuToggle.setAttribute('aria-expanded',String(open));
 }
 for(const [b,label] of [[fullQuick,'Full screen'],[display,'Controls'],[questionQuick,'Clean recording'],[middleQuick,'Middle demonstration'],[outroQuick,'Final outro'],[settingsQuick,'Settings']]){
 b.textContent=b.textContent+' · '+label;
 b.addEventListener('click',()=>setMenu(false));
 menu.append(b);
 }
 const menuClose=btn('Close studio',()=>d.close());
 menu.append(menuClose);
 const previous=btn('‹',()=>navigate(-1),'studio-clean-arrow studio-clean-prev');
 const next=btn('›',()=>navigate(1),'studio-clean-arrow studio-clean-next');
 previous.setAttribute('aria-label','Previous recording screen');
 next.setAttribute('aria-label','Next recording screen');
 function navigate(delta){
 const screens=['Q','M','O'];
 const target=screens.indexOf(screen)+delta;
 if(target>=0&&target<screens.length){
 setMenu(false);setScreen(screens[target]);
 }
 }
 const translationQuick=studioTevControls.querySelector('button');
 if(translationQuick)translationQuick.after(answerQuick);else studioTevControls.append(answerQuick);
 const flashQuestion=btn('Q',()=>openQuestionFlashcards({total:1,start:0,trigger:flashQuestion,languages:{en:lang==='en',es:lang==='es'},active:()=>d.open&&screen==='Q',load:async()=>({en:q.en,es:q.es,opts:q.opts,correct:q.correct,imgs:record.previews?.imgs||[]})}),'studio-quick-button');
 flashQuestion.title='Question flashcard · current studio MCQ';flashQuestion.setAttribute('aria-label',flashQuestion.title);flashQuestion.disabled=!Number.isInteger(q.correct)||q.correct<0||q.correct>=q.opts.length;studioTevControls.append(flashQuestion);
 quick.append(menuToggle,menu);
 shell.append(previous,next);
 setMenu(false);
 const defaults={outroVersion:3,urlBorder:'#c6a35c',urlShine:true,urlGlow:true,urlSize:100,seconds:3,shine:true,gradient:true,animation:true,speed:3,style:'color',ctaSize:1,headRoman:'Want More Practice Tests?',headEnglish2:'Register Now on Our Website',headUrdu:'مزید ٹیسٹ کے لیے ہماری ویب سائٹ پر رجسٹر کریں۔',slides:[{code:'en',name:'English',text:'Register Today for DGT Driving B Online Tests',color:'#174c86',enabled:true},{code:'ur',name:'Urdu',text:'ڈی جی ٹی ڈرائیونگ بی کے آن لائن ٹیسٹس کے لیے آج ہی رجسٹر کریں۔',color:'#087d76',enabled:true},{code:'es',name:'Spanish',text:'Regístrate hoy para los tests online del permiso B de la DGT',color:'#946817',enabled:true}]};
 const clone=x=>JSON.parse(JSON.stringify(x));const storageKey='alnoor-studio-promotion-v1';let settings=clone(defaults),timer,index=0;
 const valid=x=>x&&Number.isInteger(x.seconds)&&x.seconds>=1&&x.seconds<=120&&Array.isArray(x.slides)&&x.slides.length===3&&x.slides.every((v,i)=>v.code===defaults.slides[i].code&&typeof v.text==='string'&&v.text.length<=200&&(!v.enabled||v.text.trim())&&/^#[0-9a-f]{6}$/i.test(v.color)&&typeof v.enabled==='boolean')&&x.slides.some(v=>v.enabled)&&['headRoman','headEnglish2','headUrdu'].every(k=>typeof x[k]==='string'&&x[k].trim()&&x[k].length<=200)&&['shine','gradient','animation'].every(k=>typeof x[k]==='boolean')&&[2,3,5,8].includes(x.speed)&&['color','gold'].includes(x.style)&&[1,1.15,1.3].includes(x.ctaSize);
 try{const saved=JSON.parse(localStorage.getItem(storageKey));if(saved&&saved.outroVersion!==3){
 saved.headRoman=defaults.headRoman;
 saved.headEnglish2=defaults.headEnglish2;
 saved.headUrdu=defaults.headUrdu;
 }
 if(valid(saved)){settings={...defaults,...saved};if(!/^#[0-9a-f]{6}$/i.test(settings.urlBorder))settings.urlBorder=defaults.urlBorder;for(const k of ['urlShine','urlGlow'])if(typeof settings[k]!=='boolean')settings[k]=defaults[k];if(![80,90,100,110,120].includes(settings.urlSize))settings.urlSize=100;settings.outroVersion=3;}}catch{}
 function fitBanner(){if(!banner.clientWidth||!banner.clientHeight)return;bannerText.style.fontSize='';const max=parseFloat(getComputedStyle(bannerText).fontSize);for(let n=max;n>10&&(bannerText.scrollHeight>banner.clientHeight-16||bannerText.scrollWidth>banner.clientWidth-16);n-=.5)bannerText.style.fontSize=Math.max(10,n-.5)+'px';}
 const observer=new ResizeObserver(fitBanner);observer.observe(banner);
 function paint(){urlBox.style.setProperty('--url-border',settings.urlBorder);urlBox.style.setProperty('--url-size',settings.urlSize/100);urlBox.classList.toggle('studio-url-no-shine',!settings.urlShine);urlBox.classList.toggle('studio-url-no-glow',!settings.urlGlow);const active=settings.slides.filter(x=>x.enabled),v=active[index%active.length];bannerText.textContent=v.text;bannerText.lang=v.code;bannerText.dir=v.code==='ur'?'rtl':'ltr';banner.style.background=settings.gradient?'linear-gradient(120deg,'+v.color+','+v.color+'e8)':v.color;const rgb=v.color.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);banner.style.color=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]>.179?'#000':'#fff';banner.classList.toggle('studio-no-shine',!settings.shine);headline.children[0].textContent=settings.headRoman;
 headline.children[1].textContent=settings.headEnglish2;
 headline.children[2].textContent=settings.headUrdu;actions.classList.toggle('studio-no-animation',!settings.animation);actions.classList.toggle('studio-gold-actions',settings.style==='gold');actions.style.setProperty('--cta-speed',settings.speed+'s');actions.style.setProperty('--cta-size',settings.ctaSize);fitBanner();}
 function restart(){clearInterval(timer);index=0;paint();timer=setInterval(()=>{if(screen==='Q'&&panel.hidden){index++;paint();}},settings.seconds*1000);}
 const panel=el('section',undefined,'studio-settings');panel.hidden=true;panel.setAttribute('aria-label','Banner & outro settings');
 function toggleSettings(open){panel.hidden=!open;settingsQuick.setAttribute('aria-pressed',String(open));if(open){buildSettings();panel.querySelector('button').focus();}else menuToggle.focus({preventScroll:true});}
 function buildSettings(){panel.replaceChildren();let draft=clone(settings);const title=add(el('div',undefined,'studio-settings-row'),el('h2','Banner & Outro Settings'),btn('Close',()=>toggleSettings(false)));panel.append(title);
 const field=(label,control)=>{const l=el('label');l.append(el('span',label),control);panel.append(l);return control;};
 const select=(label,values,current)=>{const c=el('select');for(const [v,t] of values){const o=el('option',t);o.value=String(v);c.append(o);}c.value=String(current);return field(label,c);};
 const check=(label,value)=>{const c=el('input');c.type='checkbox';c.checked=value;return field(label,c);};
 const duration=select('Seconds per language',[[3,'3 seconds'],[6,'6 seconds'],[10,'10 seconds'],[15,'15 seconds'],['custom','Custom']], [3,6,10,15].includes(draft.seconds)?draft.seconds:'custom');const custom=el('input');custom.type='number';custom.min='1';custom.max='120';custom.step='1';custom.value=draft.seconds;field('Custom seconds (1–120)',custom);custom.parentElement.hidden=duration.value!=='custom';duration.onchange=()=>custom.parentElement.hidden=duration.value!=='custom';
 function textField(label,value,defaultText,rtl=false){const t=el('textarea');t.rows=2;t.maxLength=200;t.value=value;t.dir=rtl?'rtl':'ltr';field(label,t);panel.append(btn('Restore Default Text',()=>{t.value=defaultText;}));return t;}
 const slideFields=draft.slides.map((v,i)=>{panel.append(el('h3',v.name));const enabled=check('Enable '+v.name,v.enabled);const color=el('input');color.type='color';color.value=v.color;field(v.name+' colour',color);const text=textField(v.name+' banner text',v.text,defaults.slides[i].text,v.code==='ur');return {enabled,color,text};});
 const shine=check('Shining effect',draft.shine),gradient=check('Gradient background',draft.gradient);panel.append(el('h3','Outro'));
 const roman=textField('Outro line 1 - English',draft.headRoman,defaults.headRoman),
 english2=textField('Outro line 2 - English',draft.headEnglish2,defaults.headEnglish2),
 urdu=textField('Outro line 3 - Urdu',draft.headUrdu,defaults.headUrdu,true),animation=check('CTA animation',draft.animation),speed=select('Animation speed',[[2,'Fast'],[3,'Normal'],[5,'Slow'],[8,'Very slow']],draft.speed),style=select('Button style',[['color','Multicolour'],['gold','Royal gold']],draft.style),ctaSize=select('Button size',[[1,'Large'],[1.15,'Extra large'],[1.3,'Maximum']],draft.ctaSize);
 panel.append(el('h3','Website branding'));const urlBorder=el('input');urlBorder.type='color';urlBorder.value=draft.urlBorder;field('Website border colour',urlBorder);const urlShine=check('Website shining effect',draft.urlShine),urlGlow=check('Website border glow',draft.urlGlow),urlSize=select('Website font size',[[80,'80%'],[90,'90%'],[100,'100%'],[110,'110%'],[120,'120%']],draft.urlSize);panel.append(btn('Restore Default Website Style',()=>{urlBorder.value=defaults.urlBorder;urlShine.checked=defaults.urlShine;urlGlow.checked=defaults.urlGlow;urlSize.value=String(defaults.urlSize);}));
 const status=el('p');status.setAttribute('role','status');panel.append(status,add(el('div',undefined,'studio-settings-row'),btn('Apply & Save',()=>{const next={outroVersion:3,urlBorder:urlBorder.value,urlShine:urlShine.checked,urlGlow:urlGlow.checked,urlSize:Number(urlSize.value),seconds:Number(duration.value==='custom'?custom.value:duration.value),slides:draft.slides.map((v,i)=>({...v,text:slideFields[i].text.value.trim(),color:slideFields[i].color.value,enabled:slideFields[i].enabled.checked})),shine:shine.checked,gradient:gradient.checked,headRoman:roman.value.trim(),headEnglish2:english2.value.trim(),headUrdu:urdu.value.trim(),animation:animation.checked,speed:Number(speed.value),style:style.value,ctaSize:Number(ctaSize.value)};if(!valid(next)){status.textContent='Check duration, registration text and enabled language texts.';return;}settings=next;restart();try{localStorage.setItem(storageKey,JSON.stringify(settings));}catch{status.textContent='Applied for this session; browser storage unavailable.';return;}toggleSettings(false);}),btn('Reset All Defaults',()=>{settings=clone(defaults);restart();try{localStorage.setItem(storageKey,JSON.stringify(settings));}catch{}buildSettings();})));}

 function syncQuick(){
 answerQuick.hidden=screen!=='Q';
 previous.hidden=!cleanMode||screen==='Q';
 next.hidden=!cleanMode||screen==='O';
 display.setAttribute('aria-pressed',String(!tools.hidden));answerQuick.disabled=screen!=='Q';answerQuick.setAttribute('aria-pressed',String(showAnswer&&!answerQuick.disabled));outroQuick.setAttribute('aria-pressed',String(screen==='O'));questionQuick.setAttribute('aria-pressed',String(screen==='Q'));middleQuick.setAttribute('aria-pressed',String(screen==='M'));}
 function setToolsHidden(hidden){tools.hidden=hidden;shell.classList.toggle('studio-tools-hidden',hidden);syncQuick();if(hidden)menuToggle.focus({preventScroll:true});else hide.focus({preventScroll:true});}
 const hide=btn(tr('Hide tools (H)','Ocultar controles (H)'),()=>setToolsHidden(true));
 const close=btn(tr('Close studio','Cerrar estudio'),()=>d.close());
 reveal.addEventListener('click',syncQuick);outroButton.addEventListener('click',syncQuick);

const handleKey=e=>{const key=e.key.toLowerCase();
 if(cleanMode&&panel.hidden&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey&&!e.target?.matches?.('input,textarea,select,[contenteditable=true]')&&['arrowleft','arrowright'].includes(key)){
 e.preventDefault();
 if(!e.repeat)navigate(key==='arrowleft'?-1:1);
 return;
 }if(!['h','c','a','o','q','s','f','m'].includes(key)||e.ctrlKey||e.altKey||e.metaKey||e.repeat||e.target?.matches?.('input,textarea,select,[contenteditable=true]'))return;if(!panel.hidden&&key!=='s')return;e.preventDefault();if(key==='s')settingsQuick.click();else if(key==='h'||key==='c')setToolsHidden(!tools.hidden);else if(key==='a')answerQuick.click();else if(key==='o')outroQuick.click();else if(key==='f')fullQuick.click();else if(key==='m')middleQuick.click();else questionQuick.click();};
 tools.append(el('span',tr('Font','Letra')),btn('−',()=>resize(size-2)),slider,btn('+',()=>resize(size+2)),sizeText,position,reveal,outroButton,full,hide,close);
 stage.append(lesson,middle,outro);shell.append(tools,studioTevControls,stage,quick,panel);syncQuick();d.append(shell);document.body.append(d);d.addEventListener('keydown',handleKey);d.addEventListener('close',()=>{if(d.querySelector('#alnoor-question-flashcards'))closeQuestionFlashcards();clearInterval(timer);observer.disconnect();if(document.fullscreenElement===shell)document.exitFullscreen().catch(()=>{});d.remove();},{once:true});d.addEventListener("cancel",e=>{if(!panel.hidden){e.preventDefault();toggleSettings(false);}});d.showModal();resize(size);restart();if(cleanOnOpen)questionQuick.click();return d;
}
