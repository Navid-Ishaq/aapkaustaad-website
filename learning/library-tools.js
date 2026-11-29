// Admin-only UI; every operation is independently authorized by the learning endpoint.
export function mountLibraryTools({p,l,d,c,el,add,button,check,select,api,adminPanel}) {
 const selected=new Set(), checks=new Map();
 const box=el('div',undefined,'smart-library');
 const count=el('strong','0 selected');const message=el('p','Select tests to manage. Copies and linked tests start as drafts.');
 const all=check('Select all',false,v=>{selected.clear();for(const t of l.tests){if(v)selected.add(t.id);checks.get(t.id).checked=v;}refresh()});
 const allInput=all.querySelector('input');
 const op=select([['publish','Publish selected'],['unpublish','Unpublish selected'],['move','Move selected'],['copy','Copy selected'],['share','Share / Link selected']]);
 const dest=select(d.courses.filter(x=>x.id!==c.id&&x.active).map(x=>[x.id,x.name]));
 const collection=select([]);const destinations=add(el('div',undefined,'bar'),dest,collection);
 dest.setAttribute('aria-label','Destination course');collection.setAttribute('aria-label','Destination collection');op.setAttribute('aria-label','Batch operation');
 function updateCollections(){collection.replaceChildren();for(const s of d.sections.filter(x=>x.course_id===dest.value)){const o=el('option',s.name);o.value=s.id;collection.append(o)}refresh()}
 function refresh(){count.textContent=selected.size+' selected';allInput.checked=!!l.tests.length&&selected.size===l.tests.length;allInput.indeterminate=selected.size>0&&selected.size<l.tests.length;const transfer=['move','copy','share'].includes(op.value);destinations.hidden=!transfer;destinations.style.display=transfer?'flex':'none';apply.disabled=!selected.size||selected.size>100||(transfer&&!collection.value);message.textContent=selected.size>100?'Select at most 100 tests per operation.':op.value==='move'?'Only unpublished tests without attempts can move.':op.value==='share'?'Question edits synchronize; destination publication and results stay independent.':op.value==='copy'?'Independent copy; destination starts as draft.':'Only the selected course placements change publication.';}
 const apply=button('Apply to selected tests',async()=>{const operation=op.value,ids=[...selected],destination=collection.value;if(!confirm(`${operation.toUpperCase()} ${ids.length} test(s)?`))return;apply.disabled=true;try{const r=await api('library-batch',{course:c.id,tests:ids,operation,destination:['move','copy','share'].includes(operation)?destination:null});alert(`${r.affected} test(s) updated.`);await adminPanel()}finally{refresh()}},'primary');
 op.onchange=refresh;dest.onchange=updateCollections;collection.onchange=refresh;
 box.append(el('h3','Test library management'),add(el('div',undefined,'bar'),all,count,op),destinations,apply,message);
 const tg=el('div',undefined,'grid');
 for(const t of l.tests){const pick=check(t.name,false,v=>{if(v)selected.add(t.id);else selected.delete(t.id);refresh()});checks.set(t.id,pick.querySelector('input'));const badge=el('small',t.link_group?'Linked test':'Independent test');tg.append(add(el('div',undefined,'panel'),pick,badge,button('Rename',async()=>{const n=prompt('Test display name',t.name);if(n?.trim()){await api('test-rename',{test:t.id,name:n});await adminPanel()}}),check('Published',t.published,async v=>{await api('publish',{test:t.id,published:v});await adminPanel()})))}
 box.append(tg);p.append(box);updateCollections();
}
