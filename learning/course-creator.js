export function mountCourseCreator({p,d,el,add,button,api,adminPanel,onCreated}) {
 const courses=d.courses||[];
 const root=el('div',undefined,'smart-library');
 root.append(el('h3','Create a new course'));
 const help=el('details'); help.append(el('summary','How to create a course'));
 const steps=el('ol');
 for(const t of ['Course Name: Enter a meaningful name students can recognize.','Course Code: Use a unique short identifier with letters, numbers and hyphens. A suggestion is generated automatically.','Check the existing course register to avoid duplicate names and codes.','Click Create course and confirm the details.','Create a collection (for example, General Tests) to organize your tests.','Assign course permissions to the relevant students or class groups.']) steps.append(el('li',t));
 help.append(steps,el('p','Examples: Plano de Madrid → PLANO-MD; Taxi Madrid → TAXI-MD; Spanish A1 → ESP-A1; Computer Science → CS-01.')); root.append(help);
 const register=el('details');register.append(el('summary',`View existing courses & codes (${courses.length})`));
 const wrap=el('div');wrap.style.overflowX='auto';const table=el('table');table.style.cssText='width:100%;border-collapse:collapse;text-align:left';
 const head=el('thead'),hr=el('tr');for(const t of ['No.','Course name','Course code','Status']){const th=el('th',t);th.scope='col';th.style.padding='8px';hr.append(th)}head.append(hr);table.append(head);const body=el('tbody');
 courses.forEach((c,i)=>{const tr=el('tr');for(const t of [String(i+1),c.name,c.code,c.active?'Active':'Archived']){const td=el('td',t??'');td.style.cssText='padding:8px;border-top:1px solid #d9e3ed;overflow-wrap:anywhere';tr.append(td)}body.append(tr)});table.append(body);wrap.append(table);register.append(wrap);root.append(register);
 const name=el('input'),code=el('input'); name.id='new-course-name';code.id='new-course-code';name.placeholder='e.g. Plano de Madrid';code.placeholder='e.g. PLANO-MD';name.required=code.required=true;name.autocomplete=code.autocomplete='off';
 const field=(id,title,input,hint)=>{const box=el('div');box.style.cssText='flex:1 1 240px;min-width:0';const label=el('label',title);label.htmlFor=id;input.style.cssText='display:block;width:100%;box-sizing:border-box;margin:6px 0';box.append(label,input,el('small',hint));return box};
 root.append(add(el('div',undefined,'bar'),field(name.id,'Course Name *',name,'Full name shown to students.'),field(code.id,'Course Code *',code,'Unique identifier, e.g. PLANO-MD.')));
 const note=el('p');note.setAttribute('role','status');const preview=el('p');let manual=false,creating=false;
 const suggest=()=>name.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim().replace(/[^A-Z0-9]+/g,'-').replace(/^-+|-+$/g,'');
 const normalize=s=>String(s??'').trim().toUpperCase();
 function issue(){const n=name.value.trim(),c=normalize(code.value);if(!n||!c)return 'Enter both required fields.';if(!/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(c))return 'Use letters, numbers and single hyphens only.';if(courses.some(x=>normalize(x.code)===c))return 'This course code is already registered, including archived courses.';return ''}
 const create=button('Create course',async()=>{if(creating||issue())return;const n=name.value.trim(),c=normalize(code.value);if(!confirm(`Create course?\n\nName: ${n}\nCode: ${c}\n\nNext: create a collection and assign student permissions.`))return;creating=true;refresh();try{await api('course-create',{name:n,code:c});onCreated(c);await adminPanel()}finally{creating=false;refresh()}},'primary');
 function refresh(){const problem=issue();const duplicateName=courses.some(x=>normalize(x.name)===normalize(name.value));note.textContent=problem|| (duplicateName?'Code available in loaded register. A course with this name already exists; verify before creating.':'Code available in loaded register.');note.style.color=problem||duplicateName?'#805719':'#087d76';preview.textContent=`Preview: ${name.value.trim()||'Course name'} · ${normalize(code.value)||'Course code'}`;create.disabled=creating||!!problem}
 name.oninput=()=>{if(!manual)code.value=suggest();refresh()};code.oninput=()=>{manual=!!code.value;refresh()};code.onblur=()=>{code.value=normalize(code.value);refresh()};const auto=el('button','Use suggested code');auto.type='button';auto.onclick=()=>{manual=false;code.value=suggest();refresh()};root.append(note,preview,add(el('div',undefined,'bar'),auto,create),el('small','After creating a course, add a collection and assign student or group permissions.'));p.append(root);refresh();
}
