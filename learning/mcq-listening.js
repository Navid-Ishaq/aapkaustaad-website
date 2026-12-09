import {openListeningStudio,closeListeningStudio} from './mcq-listening-studio.js?v=2';
// AL-NOOR Smart MCQ Listening V1 — visible question and options only.
const names={es:'Spanish',en:'English',ur:'Urdu'}, locales={es:'es-ES',en:'en-GB',ur:'ur-IN'};
const preferred={es:'Microsoft Alvaro Online',en:'Microsoft Ryan Online',ur:'Microsoft Salman Online'};
const synth=window.speechSynthesis;
const key='alnoor-mcq-listening-v1';
let prefs={repeat:1,rate:0.9,voices:{},highlight:true,original:'auto'};
try{const p=JSON.parse(localStorage.getItem(key)||'null');if(p)prefs={...prefs,...p,voices:p.voices||{}};}catch{}
let job=null;
const make=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const button=(text,fn)=>{const b=make('button',text);b.type='button';b.onclick=fn;return b;};
const visible=n=>!!n&&n.isConnected&&!n.closest('[hidden]')&&n.getClientRects().length>0&&getComputedStyle(n).visibility!=='hidden';
function collect(panel){
 const q=panel.querySelector('.question');if(!visible(q))return [];
 const result=[];
 const read=(root,urdu,label)=>{for(const lang of ['es','en','ur']){const n=lang==='ur'?urdu:root.querySelector(':scope > .'+lang);if(!visible(n))continue;let text=n.textContent.trim();if(label&&lang!=='ur')text=text.replace(/^[A-Z]\s*[—–-]\s*/,'');if(text)result.push({lang,text:label?`${label}. ${text}`:text,node:n});}};
 const pair=q.nextElementSibling;read(q,pair?.classList.contains('tev-pair')?pair.querySelector('.tev-urdu'):null,'');
 panel.querySelectorAll('button.option').forEach((b,i)=>{if(visible(b))read(b,b.querySelector('.tev-pair .tev-urdu'),String.fromCharCode(65+i));});
 return result;
}
function voices(lang){return (synth?.getVoices()||[]).filter(v=>v.lang.toLowerCase().split('-')[0]===lang);}
function voice(lang){const vs=voices(lang);return vs.find(v=>v.voiceURI===prefs.voices[lang])||vs.find(v=>v.name.includes(preferred[lang]))||vs.find(v=>v.lang===locales[lang])||vs[0];}
export function stopMcqListening(){closeListeningStudio();const old=job;job=null;if(old){clearTimeout(old.timer);old.observer.disconnect();old.highlight?.classList.remove('aln-v1-speaking');synth?.cancel();old.play.textContent='🔊';old.play.setAttribute('aria-pressed','false');}}
function settings(panel,studio){
 const d=make('dialog');d.className='mcq-listen-dialog';const title=make('h2','MCQ Listening');d.append(title);const langs=studio?['es','en','ur']:[...new Set(collect(panel).map(x=>x.lang))];d.append(make('p',studio?'Studio: one original language, followed by stored Urdu. Roman Urdu is silent.':'Automatic: '+(langs.map(x=>names[x]).join(' → ')||'No visible MCQ text')));
 const selects={};const row=(label,n)=>{const l=make('label',label);l.append(n);d.append(l);};
 for(const lang of langs){const s=make('select');const fill=()=>{const current=s.options.length?s.value:(prefs.voices[lang]||'');s.replaceChildren();const def=make('option','Automatic / preferred voice');def.value='';s.append(def);for(const v of voices(lang)){const o=make('option',v.lang+' · '+v.name);o.value=v.voiceURI;s.append(o);}s.value=[...s.options].some(o=>o.value===current)?current:'';};fill();synth?.addEventListener('voiceschanged',fill);d.addEventListener('close',()=>synth?.removeEventListener('voiceschanged',fill),{once:true});selects[lang]=s;row(names[lang]+' voice',s);}
 const repeat=make('select');for(const n of [1,2,3,5,7,'custom']){const o=make('option',String(n));o.value=String(n);repeat.append(o);}repeat.value=[1,2,3,5,7].includes(prefs.repeat)?String(prefs.repeat):'custom';const custom=make('input');custom.type='number';custom.min='1';custom.max='20';custom.value=String(prefs.repeat);custom.hidden=repeat.value!=='custom';repeat.onchange=()=>custom.hidden=repeat.value!=='custom';row('MCQ repetitions',repeat);row('Custom repetitions (1–20)',custom);const rate=make('select');for(const [v,t] of [[0.75,'Slow'],[0.9,'Clear'],[1,'Normal'],[1.15,'Fast']]){const o=make('option',t);o.value=String(v);rate.append(o);}rate.value=String(prefs.rate);row('Voice speed',rate);
 const original=make('select');for(const [v,t] of [['auto','Automatic (Spanish first when both are visible)'],['es','Spanish'],['en','English']]){const o=make('option',t);o.value=v;original.append(o);}original.value=prefs.original||'auto';row('Studio original language',original);const highlight=make('input');highlight.type='checkbox';highlight.checked=prefs.highlight!==false;row('Highlight currently spoken line',highlight);d.append(make('p','Reads the question, then options. Authorised answers only. Roman Urdu is not spoken. No answers are selected.'));d.append(button('Save',()=>{prefs.repeat=Math.max(1,Math.min(20,Math.floor(Number(repeat.value==='custom'?custom.value:repeat.value)||1)));prefs.rate=Number(rate.value)||0.9;prefs.original=original.value;prefs.highlight=highlight.checked;for(const [l,s] of Object.entries(selects))prefs.voices[l]=s.value;try{localStorage.setItem(key,JSON.stringify(prefs));}catch{}d.close();}),button('Close',()=>d.close()));d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
}
export function mountMcqListening(panel,header,studio=null){
 const l=button('L',()=>{stopMcqListening();settings(panel,studio);});l.title='Listening settings';l.setAttribute('aria-label',l.title);l.className='tev-circle';
 const play=button('🔊',()=>{if(studio){stopMcqListening();openListeningStudio({panel,model:studio,prefs,voice,locales,synth});return;}if(job?.panel===panel){stopMcqListening();return;}stopMcqListening();const items=collect(panel);if(!items.length||!synth||!window.SpeechSynthesisUtterance){play.title='Speech or visible question unavailable';return;}
 const signature=JSON.stringify(items.map(({lang,text})=>({lang,text})));const alive=()=>panel.isConnected&&JSON.stringify(collect(panel).map(({lang,text})=>({lang,text})))===signature;const state={panel,play,timer:null,observer:new MutationObserver(()=>{if(job===state&&!alive())stopMcqListening();})};job=state;play.textContent='■';play.setAttribute('aria-pressed','true');state.observer.observe(document.getElementById('view')||document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','class','style']});let index=0,round=0;
 function next(){if(job!==state)return;if(!alive()){stopMcqListening();return;}if(index===items.length){index=0;if(++round>=prefs.repeat){stopMcqListening();return;}}const item=items[index++];state.highlight?.classList.remove('aln-v1-speaking');state.highlight=item.node;if(prefs.highlight!==false)item.node.classList.add('aln-v1-speaking');item.node.scrollIntoView({block:'nearest'});const v=voice(item.lang);const u=new SpeechSynthesisUtterance(item.text);u.lang=v?.lang||locales[item.lang];if(v)u.voice=v;u.rate=prefs.rate;u.onend=()=>{if(job===state)state.timer=setTimeout(next,180);};u.onerror=()=>{if(job===state){stopMcqListening();play.title='Speech unavailable for '+names[item.lang];}};try{synth.speak(u);}catch{stopMcqListening();}}
 next();});play.title=studio?'Open Smart MCQ Learning Studio':'Listen / stop current MCQ';play.setAttribute('aria-label',play.title);play.setAttribute('aria-pressed','false');play.className='tev-circle';header.append(l,play);
}
window.addEventListener('pagehide',stopMcqListening);