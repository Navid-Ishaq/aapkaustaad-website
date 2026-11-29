// Admin-only UI; every operation is independently authorized by the learning endpoint.
export function mountLibraryTools({p,l,d,c,el,add,button,check,select,api,adminPanel}) {
 const selected=new Set(), checks=new Map();
 const box=el('div',undefined,'smart-library');
 const count=el('strong','0 selected');const message=el('p','Select tests to manage. Copies and linked tests start as drafts.');
 const all=check('Select all',false,v=>{selected.clear();for(const t of l.tests){if(v)selected.add(t.id);checks.get(t.id).checked=v;}refresh()});
 const allInput=all.querySelector('input');
 const op=select([['publish','Publish selected'],['unpublish','Unpublish selected'],['move','Move selected'],['copy','Copy selected'],['share','Share / Link selected'],...(d.owner?[['clear-history','Clear attempt history']]:[])]);
 const dest=select(d.courses.filter(x=>x.id!==c.id&&x.active).map(x=>[x.id,x.name]));
 const collection=select([]);const destinations=add(el('div',undefined,'bar'),dest,collection);
 dest.setAttribute('aria-label','Destination course');collection.setAttribute('aria-label','Destination collection');op.setAttribute('aria-label','Batch operation');
 function updateCollections(){collection.replaceChildren();for(const s of d.sections.filter(x=>x.course_id===dest.value)){const o=el('option',s.name);o.value=s.id;collection.append(o)}refresh()}
 function refresh(){count.textContent=selected.size+' selected';allInput.checked=!!l.tests.length&&selected.size===l.tests.length;allInput.indeterminate=selected.size>0&&selected.size<l.tests.length;const transfer=['move','copy','share'].includes(op.value);destinations.hidden=!transfer;destinations.style.display=transfer?'flex':'none';apply.disabled=!selected.size||selected.size>100||(transfer&&!collection.value);message.textContent=selected.size>100?'Select at most 100 tests per operation.':op.value==='clear-history'?'Permanently removes selected test attempts. Unpublish first. Active exams are protected.':op.value==='move'?'Only unpublished tests without attempts can move.':op.value==='share'?'Question edits synchronize; destination publication and results stay independent.':op.value==='copy'?'Independent copy; destination starts as draft.':'Only the selected course placements change publication.';}
 const apply=button('Apply to selected tests',async()=>{const operation=op.value,ids=[...selected],destination=collection.value;if(operation==='clear-history'){
  apply.disabled=true;try{
   const preview=await api('test-history-preview',{course:c.id,tests:ids});
   if(preview.active_exams)throw Error(`${preview.active_exams} active exam(s). Finish them before clearing history.`);
   if(!preview.count){alert('No attempt history to clear.');return;}
   const names=l.tests.filter(t=>ids.includes(t.id)).map(t=>t.name).join(', ');
   const dlg=document.createElement('dialog');dlg.style.cssText='width:min(520px,90vw);border:1px solid #d9e3ed;border-radius:16px;padding:24px;color:#18344e;background:white';
   const heading=el('h2','Clear attempt history?');heading.style.color='#a43730';
   const info=el('p',`${c.name} — ${names}. Permanently delete ${preview.count} attempt(s), including unfinished practice and expired exams? Questions, images and links remain unchanged.`);
   const input=el('input');input.placeholder='Type DELETE';input.setAttribute('aria-label','Type DELETE to confirm');
   const cancel=el('button','Cancel'), remove=el('button','Clear history');remove.disabled=true;remove.style.cssText='background:#a43730;color:white';
   const bar=add(el('div',undefined,'bar'),cancel,remove);dlg.append(heading,info,input,bar);document.body.append(dlg);
   const approved=await new Promise(resolve=>{input.oninput=()=>remove.disabled=input.value!=='DELETE';cancel.onclick=()=>dlg.close('cancel');remove.onclick=()=>dlg.close('delete');dlg.onclose=()=>{resolve(dlg.returnValue==='delete');dlg.remove()};dlg.showModal();input.focus()});
   if(!approved)return;
   const result=await api('test-history-clear',{course:c.id,tests:ids,expected:preview.count,confirm:'DELETE'});alert(`${result.deleted} attempt(s) deleted.`);await adminPanel();
  }finally{refresh()}return;
 }if(!confirm(`${operation.toUpperCase()} ${ids.length} test(s)?`))return;apply.disabled=true;try{const r=await api('library-batch',{course:c.id,tests:ids,operation,destination:['move','copy','share'].includes(operation)?destination:null});alert(`${r.affected} test(s) updated.`);await adminPanel()}finally{refresh()}},'primary');
 op.onchange=refresh;dest.onchange=updateCollections;collection.onchange=refresh;
 box.append(el('h3','Test library management'),add(el('div',undefined,'bar'),all,count,op),destinations,apply,message);
 const tg=el('div',undefined,'grid');
 for(const t of l.tests){const pick=check(t.name,false,v=>{if(v)selected.add(t.id);else selected.delete(t.id);refresh()});checks.set(t.id,pick.querySelector('input'));const badge=el('small',t.link_group?'Linked test':'Independent test');tg.append(add(el('div',undefined,'panel'),pick,badge,button('Rename',async()=>{const n=prompt('Test display name',t.name);if(n?.trim()){await api('test-rename',{test:t.id,name:n});await adminPanel()}}),check('Published',t.published,async v=>{await api('publish',{test:t.id,published:v});await adminPanel()})))}
 box.append(tg);p.append(box);updateCollections();
}
