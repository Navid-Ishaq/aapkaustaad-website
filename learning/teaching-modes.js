import {openVocabularyFlashcards} from './vocabulary-flashcards.js?v=4187c';
// R4.18: read-only presentation of existing teaching content.
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const textOK=v=>typeof v==='string'&&v.trim().length>0;

// R4.18.2: presentation preference only, never modifies saved teaching data.
const positionKeys=new Map();
function readPosition(key){if(positionKeys.has(key))return positionKeys.get(key);let v=false;try{v=localStorage.getItem('alnoor-teaching-position:'+key)==='roman';}catch{}positionKeys.set(key,v);return v;}
function reorderPosition(root,romanFirst){const ordered=romanFirst?['ur-Latn','ur']:['ur','ur-Latn'];for(const lang of ordered){const child=[...root.children].find(n=>n.lang===lang);if(child)root.append(child);}}
function applyPosition(key,romanFirst){for(const root of document.querySelectorAll('[data-tev-position]'))if(root.dataset.tevPosition===key){if(root.tagName==='BUTTON'){root.setAttribute('aria-pressed',String(romanFirst));root.title=romanFirst?'Position: Roman Urdu first':'Position: Urdu first';root.setAttribute('aria-label',root.title);}else reorderPosition(root,romanFirst);}}
function changePosition(key){const v=!readPosition(key);positionKeys.set(key,v);try{localStorage.setItem('alnoor-teaching-position:'+key,v?'roman':'urdu');}catch{}applyPosition(key,v);}

export function teachingModes(q,{allowExplanation=true}={}){
 const d=q?.teaching,n=q?.opts?.length;
 const translation=Number.isInteger(n)&&n>=2&&['urdu','roman'].every(k=>textOK(d?.[k]?.question)&&Array.isArray(d[k].options)&&d[k].options.length===n&&d[k].options.every(textOK));
 const explanation=allowExplanation&&translation&&['urdu','roman'].every(k=>textOK(d[k].title)&&Array.isArray(d[k].explanation)&&d[k].explanation.length===3&&d[k].explanation.every(textOK)&&textOK(d[k].remember));
 const vocabulary=translation&&Array.isArray(d.vocabulary)&&d.vocabulary.length>0&&d.vocabulary.every(r=>Array.isArray(r)&&r.length===4&&r.every(v=>typeof v==='string')&&textOK(r[2])&&textOK(r[3])&&(textOK(r[0])||textOK(r[1])));
 return {T:!!translation,E:!!explanation,V:!!vocabulary};
}
function languageNode(tag,text,key,cls){const n=node(tag,text,cls);n.lang=key==='urdu'?'ur':'ur-Latn';n.dir=key==='urdu'?'rtl':'ltr';return n;}
export function translationPair(urdu,roman){const wrap=node('div',undefined,'tev-pair');wrap.append(languageNode('div',urdu,'urdu','tev-urdu'),languageNode('div',roman,'roman','tev-roman'));return wrap;}
export function teachingView(q,mode){const d=q.teaching,wrap=node('section',undefined,'tev-view');
 if(mode==='E'){
  const h=node('div',undefined,'tev-heading');h.append(languageNode('h2',d.urdu.title,'urdu'),languageNode('h3',d.roman.title,'roman'));wrap.append(h);
  for(const key of ['urdu','roman']){const t=d[key],section=languageNode('section',undefined,key,'tev-explanation tev-'+key),ol=node('ol');section.append(node('h3',key==='urdu'?'سمجھنے کی بات':'Samajhne ki baat'));t.explanation.forEach(s=>ol.append(node('li',s)));section.append(ol,node('p',t.remember,'tev-remember'));wrap.append(section);}
 }else if(mode==='V'){
  const h=node('h2','Important Vocabulary · اہم الفاظ','tev-heading'),scroll=node('div',undefined,'tev-table-scroll'),table=node('table',undefined,'tev-table'),head=node('thead'),body=node('tbody'),row=node('tr');
  const columns=[0,1,2,3].filter(i=>d.vocabulary.every(r=>textOK(r[i])));const serial=node('th','S.No.','tev-vocab-serial');serial.scope='col';row.append(serial);for(const i of columns){const th=node('th',['English','Español','Roman Urdu','اردو'][i]);th.scope='col';row.append(th);}head.append(row);
  d.vocabulary.forEach((r,index)=>{const tr=node('tr');tr.append(node('td',String(index+1),'tev-vocab-serial'));columns.forEach(i=>{const td=node('td',r[i]);if(i===3){td.dir='rtl';td.lang='ur';}if(i===2)td.lang='ur-Latn';tr.append(td);});body.append(tr);});table.append(head,body);scroll.append(table);wrap.append(h,scroll);
 }return wrap;
}
export function mountTeachingModes({q,controls,question,options,normal,alternate,onMode,allowExplanation=true,buttonClass='tev-circle',initial='',positionKey='studio',flashLanguages={en:true,es:true}}){
 const available=teachingModes(q,{allowExplanation});if(!available.T)return null;
 if(options.length!==q.opts.length)return null;
 const translations=[translationPair(q.teaching.urdu.question,q.teaching.roman.question),...q.opts.map((_,i)=>translationPair(q.teaching.urdu.options[i],q.teaching.roman.options[i]))];
 translations.forEach(n=>{n.dataset.tevPosition=positionKey;reorderPosition(n,readPosition(positionKey));});question.after(translations[0]);options.forEach((n,i)=>n.append(translations[i+1]));
 let active='';const buttons={};
 function setMode(next){active=available[next]?next:'';for(const [k,b] of Object.entries(buttons))b.setAttribute('aria-pressed',String(k===active));translations.forEach(n=>n.hidden=active!=='T');normal.hidden=active==='E'||active==='V';alternate.hidden=!normal.hidden;alternate.replaceChildren();if(normal.hidden){const presentation=teachingView(q,active);if(active==='E'){const heading=presentation.querySelector('.tev-heading');for(const root of [heading,presentation]){root.dataset.tevPosition=positionKey;reorderPosition(root,readPosition(positionKey));}}alternate.append(presentation);}onMode?.(active);}
 for(const [k,label] of [['T','Translation'],['E','Explanation'],['V','Vocabulary']]){const b=node('button',k,buttonClass);b.type='button';b.title=available[k]?label:(k==='E'?'Explanation available after answering, when teaching content is ready':label+' pending');b.setAttribute('aria-label',b.title);b.disabled=!available[k];b.onclick=()=>setMode(active===k?'':k);controls.append(b);buttons[k]=b;}
 const p=node('button','P',buttonClass);p.type='button';p.dataset.tevPosition=positionKey;p.onclick=()=>changePosition(positionKey);p.title=readPosition(positionKey)?'Position: Roman Urdu first':'Position: Urdu first';p.setAttribute('aria-label',p.title);p.setAttribute('aria-pressed',String(readPosition(positionKey)));controls.append(p);const w=node('button','W',buttonClass);w.type='button';w.title=available.V?'Word flashcards':'Vocabulary pending';w.setAttribute('aria-label',w.title);w.disabled=!available.V;w.onclick=()=>openVocabularyFlashcards(q.teaching.vocabulary,flashLanguages,w);controls.append(w);setMode(initial);return {setMode,get mode(){return active;}};
}
