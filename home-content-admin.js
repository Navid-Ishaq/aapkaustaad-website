import {defaults,languages,valid} from './home-content-data.js?v=1';
export function mountHomeContent(db,isOwner){
const trigger=document.getElementById('home-content-open');if(!trigger)return;
let dialog,epoch=0;
const el=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
function close(){epoch++;if(dialog?.open)dialog.close();}
trigger.onclick=async()=>{if(!isOwner()||dialog?.open)return;const ticket=++epoch;
if(!dialog){dialog=el('dialog');dialog.className='pricing-editor home-content-editor';document.body.append(dialog);dialog.addEventListener('close',()=>epoch++);}
dialog.replaceChildren();dialog.append(el('h2','Manage Homepage Slides'));const status=el('p','Loading…');status.setAttribute('role','status');dialog.append(status);const exit=el('button','Close');exit.type='button';exit.onclick=close;dialog.append(exit);dialog.showModal();
let row;try{const r=await db.from('alnoor_home_content').select('data,revision').eq('id',1).single();if(r.error)throw r.error;row=r.data;if(!valid(row.data))throw Error('Invalid stored content');}catch(e){if(ticket===epoch)status.textContent='Content unavailable: '+(e.message||'Check migration');return;}
if(ticket!==epoch||!isOwner())return;const draft=structuredClone(row.data);let revision=row.revision,idx=0,lang='ur',busy=false;
const form=el('form');dialog.insertBefore(form,exit);const settings=el('div');form.append(settings);const editor=el('div');form.append(editor);const footer=el('div');footer.className='home-content-actions';form.append(footer);
function field(parent,label,input){const wrap=el('label');wrap.append(el('span',label),input);parent.append(wrap);return input;}
function select(values,current){const s=el('select');for(const [v,t] of values){const o=el('option',t);o.value=v;s.append(o);}s.value=current;return s;}
const options=[['ur','اردو'],['en','English'],['es','Español'],['ro','Roman Urdu']];
const def=field(settings,'Default visitor language',select(options,draft.language));def.onchange=()=>draft.language=def.value;
const sec=el('input');sec.type='number';sec.min=3;sec.max=120;sec.step=1;sec.required=true;sec.value=draft.seconds;field(settings,'Slide duration (seconds)',sec);sec.oninput=()=>draft.seconds=sec.valueAsNumber;
const auto=el('input');auto.type='checkbox';auto.checked=draft.auto;field(settings,'Automatic rotation',auto);auto.onchange=()=>draft.auto=auto.checked;
function button(parent,text,fn,disabled=false){const b=el('button',text);b.type='button';b.disabled=disabled;b.onclick=fn;parent.append(b);return b;}
function draw(){editor.replaceChildren();const picker=field(editor,'Select slide',select(draft.slides.map((s,i)=>[String(i),(i+1)+'. '+s.text.ur[0]+(s.enabled?'':' (disabled)')]),String(idx)));picker.onchange=()=>{idx=Number(picker.value);draw();};const bar=el('div');editor.append(bar);button(bar,'↑ Move up',()=>{[draft.slides[idx-1],draft.slides[idx]]=[draft.slides[idx],draft.slides[idx-1]];idx--;draw();},idx===0);button(bar,'↓ Move down',()=>{[draft.slides[idx+1],draft.slides[idx]]=[draft.slides[idx],draft.slides[idx+1]];idx++;draw();},idx===draft.slides.length-1);button(bar,'Add slide',()=>{draft.slides.push(structuredClone(defaults.slides[0]));idx=draft.slides.length-1;draw();},draft.slides.length>=30);button(bar,'Remove slide',()=>{if(confirm('Remove this slide from the draft?')){draft.slides.splice(idx,1);idx=Math.min(idx,draft.slides.length-1);draw();}},draft.slides.length===1);
const s=draft.slides[idx];const on=el('input');on.type='checkbox';on.checked=s.enabled;field(editor,'Enable slide',on);on.onchange=()=>s.enabled=on.checked;
const lg=field(editor,'Edit translation',select(options,lang));lg.onchange=()=>{lang=lg.value;draw();};
for(const [key,title] of [['bg','Background colour'],['fg','Heading colour']]){const color=el('input');color.type='color';color.value=s[key];field(editor,title,color);color.oninput=()=>{s[key]=color.value;preview();};}
for(const [j,label] of ['Heading','Paragraph','Closing sentence'].entries()){const t=el('textarea');t.rows=3;t.maxLength=1000;t.required=true;t.value=s.text[lang][j];t.dir=lang==='ur'?'rtl':'ltr';field(editor,label,t);t.oninput=()=>{s.text[lang][j]=t.value;preview();};}
const pv=el('div');pv.className='home-content-preview';editor.append(pv);function preview(){pv.replaceChildren();pv.style.background=s.bg;pv.dir=lang==='ur'?'rtl':'ltr';const h=el('h3',s.text[lang][0]);h.style.setProperty('color',s.fg,'important');pv.append(h,el('p',s.text[lang][1]),el('strong',s.text[lang][2]));}preview();}
draw();const save=el('button','Save slideshow settings');save.type='submit';footer.append(save);const result=el('p');result.setAttribute('role','status');footer.append(result);status.textContent='Edit all four translations before saving. Add slide copies a template for editing.';
form.onsubmit=async e=>{e.preventDefault();if(busy||!isOwner())return;if(!valid(draft)){result.textContent='Check all translations, duration and enabled slides.';return;}busy=true;save.disabled=true;const snapshot=structuredClone(draft);result.textContent='Saving…';try{const r=await db.rpc('alnoor_save_home_content',{p_data:snapshot,p_revision:revision});if(r.error)throw r.error;revision=r.data;if(ticket!==epoch)return;result.textContent='Slideshow Updated Successfully!';const pop=el('dialog');pop.className='pricing-result';const h=el('h2','Slideshow Updated Successfully!');h.style.setProperty('color','#ffe09a','important');pop.append(el('div','✓'),h,el('p','Saved. Refresh the homepage to view your changes.'));button(pop,'Done',()=>pop.close());document.body.append(pop);pop.addEventListener('close',()=>pop.remove(),{once:true});pop.showModal();}catch(e){result.textContent=e.message||'Save failed';}finally{busy=false;save.disabled=false;}};
};return close;
}
