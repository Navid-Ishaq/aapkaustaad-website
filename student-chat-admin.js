import {mountHomeContent} from './home-content-admin.js?v=1';
import {mountPricingAdmin} from './pricing-admin.js?v=2';
import {smartConfirm,smartPrompt,smartNotice} from './smart-dialog.js?v=4188';
import {coursePicker} from './student-chat-courses.js?v=4188';
import {createDeviceCell} from './student-security-panel.js?v=20261209-mrd';
// All account reads/changes go through the authenticated, server-authorized Edge Function.
export function createAdminTools({db,edge,getClasses,status,element,button}) {
 const $=id=>document.getElementById(id);
 let studentPage=0,teacherPage=0,isOwner=false,version=0,edit=null,saveBusy=false,deletion=null,deleteBusy=false;
 let studentSearch='',studentGeneration=0,searchTimer;
 const closePricing=mountPricingAdmin(db,()=>isOwner); const closeHomeContent=mountHomeContent(db,()=>isOwner);
 const searchInput=$('sc-student-search'),searchNote=$('sc-student-search-note');
 const deleteDialog=$('delete-dialog');
 function openDeletion(data){deletion=data;$('delete-confirm-form').reset();$('delete-error').textContent='';const account=data.kind==='account';$('delete-title').textContent=account?'Delete '+(data.p.role==='admin'?'Teacher Admin':'student')+' account':'Delete class history';$('delete-description').textContent=account?data.p.display_name+' · '+data.p.email:data.preview.class_name;$('delete-detail').textContent=account?'Login, profile and class memberships will be removed. Existing messages stay as '+(data.p.role==='admin'?'Former teacher':'Former student')+'.':data.preview.count+' messages before '+data.preview.before_date+' at 00:00 Europe/Madrid will be deleted. The selected date and later messages stay.';if(data.kind==='class'){$('delete-title').textContent='Delete class permanently';$('delete-description').textContent=data.preview.class_name;$('delete-detail').textContent='This class, '+data.preview.members+' memberships and all '+data.preview.count+' messages with their media will be permanently removed. Student accounts will remain. Type DELETE to confirm.';}deleteDialog.showModal();$('delete-word').focus();}
 $('delete-x').onclick=()=>$('delete-cancel').click();
 $('delete-cancel').onclick=()=>{if(!deleteBusy)deleteDialog.close();};
 deleteDialog.addEventListener('cancel',e=>{if(deleteBusy)e.preventDefault();});
 deleteDialog.addEventListener('close',()=>{deletion=null;$('delete-confirm-form').reset();});
 $('delete-confirm-form').onsubmit=async e=>{e.preventDefault();if(!deletion||deleteBusy||$('delete-word').value!=='DELETE')return;const data=deletion,ticket=version;deleteBusy=true;$('delete-submit').disabled=true;$('delete-cancel').disabled=true;
  try{const result=await edge('chat-admin',data.kind==='class'?{action:'delete-class',class_id:data.preview.class_id,confirm_name:data.preview.class_name,expected_count:data.preview.count,expected_members:data.preview.members,expected_revision:data.preview.revision,confirmation:'DELETE'}:data.kind==='account'?{action:'delete-account',user_id:data.p.id,confirm_email:data.p.email,confirmation:'DELETE'}:{action:'cleanup-history',class_id:data.preview.class_id,before_date:data.preview.before_date,expected_count:data.preview.count,expected_revision:data.preview.revision,confirmation:'DELETE'});if(ticket!==version)return;deleteDialog.close();await load();window.dispatchEvent(new Event('chat:refresh-admin'));status(data.kind==='class'?'Class deleted. Student accounts preserved.'+(result.data.storage_cleanup_pending?' Some media files are queued for cleanup.':''):data.kind==='account'?'Account deleted. Class history preserved.':result.data.deleted_count+' messages permanently deleted from '+data.preview.class_name+'.'+(result.data.storage_cleanup_pending?' Some media files are queued for cleanup. Use Clean unused media files to retry.':''));}
  catch(e){if(ticket===version)$('delete-error').textContent=e.message;}finally{deleteBusy=false;$('delete-submit').disabled=false;$('delete-cancel').disabled=false;}
 };
 $('cleanup-preview-form').onsubmit=async e=>{e.preventDefault();if(!isOwner)return;const submit=e.submitter;if(submit.disabled)return;submit.disabled=true;try{const response=await edge('chat-admin',{action:'preview-cleanup',class_id:$('cleanup-class').value,before_date:$('cleanup-date').value});if(!response.data.count){status('No messages before that date. Nothing deleted.');return;}openDeletion({kind:'history',preview:response.data});}catch(e){status(e.message,true);}finally{submit.disabled=false;}};
  const dialog=$('account-dialog');
 const runChange=async fn=>{try{await fn();}catch(e){status(e.message||'Change failed',true);throw e;}};
 function closePopovers(){document.querySelectorAll('.sc-class-popover:popover-open').forEach(p=>p.hidePopover());}
 $('media-collect').onclick=async()=>{if(!isOwner)return;const button=$('media-collect');button.disabled=true;try{const result=await edge('chat-media',{action:'collect'});status(result.ok?'Unused media file cleanup complete.':'Some files are still queued. Please retry cleanup shortly.');}catch(e){status(e.message,true);}finally{button.disabled=false;}};
 function reset(){closePricing?.();closeHomeContent?.();clearTimeout(searchTimer);studentGeneration++;studentSearch='';searchInput.value='';searchNote.textContent='';studentPage=0;teacherPage=0;document.querySelectorAll('.sc-course-dialog').forEach(d=>{d.close();d.remove();});version++;isOwner=false;$('pricing-admin-open').hidden=true;$('home-content-open').hidden=true;closePopovers();document.querySelectorAll('.sc-class-popover').forEach(p=>p.remove());$('admin-students').replaceChildren();$('admin-teachers').replaceChildren();$('owner-panel').hidden=true;dialog.close();deleteDialog.close();$('account-edit-form').reset();edit=null;deletion=null;}
 function openEditor(p,kind){
  edit={p,kind};$('account-edit-form').reset();$('edit-error').textContent='';$('edit-title').textContent=(kind==='password'?'Reset password':kind==='email'?'Change email':'Edit name')+' · '+p.display_name;
  $('edit-value-label').textContent=kind==='password'?'New temporary password':kind==='email'?'Email address':'Display name';
  const input=$('edit-value');input.type=kind==='password'?'password':kind==='email'?'email':'text';input.autocomplete=kind==='password'?'new-password':'off';input.minLength=kind==='password'?8:1;input.maxLength=kind==='password'?128:kind==='email'?254:80;input.value=kind==='email'?p.email:kind==='name'?p.display_name:'';
  $('edit-confirm-wrap').hidden=kind!=='password';$('edit-confirm').required=kind==='password';$('edit-help').textContent=kind==='password'?'Use 8–128 characters with uppercase, lowercase, number and symbol. You can change your password anytime from your account.':kind==='email'?'This changes the login email directly. Verify the spelling before saving.':'Existing messages keep the name recorded when they were sent.';
  dialog.showModal();input.focus();
 }
 $('edit-x').onclick=()=>$('edit-cancel').click();
 $('edit-cancel').onclick=()=>{if(!saveBusy)dialog.close();};
 dialog.addEventListener('cancel',e=>{if(saveBusy)e.preventDefault();});
 dialog.addEventListener('close',()=>{$('account-edit-form').reset();edit=null;});
 $('account-edit-form').onsubmit=async e=>{
  e.preventDefault();if(saveBusy||!edit)return;const {p,kind}=edit;const ticket=version;
  if(kind==='password'&&$('edit-value').value!==$('edit-confirm').value){$('edit-error').textContent='Passwords do not match.';return;}
  saveBusy=true;$('edit-save').disabled=true;$('edit-cancel').disabled=true;
  try{await edge('chat-admin',{action:kind==='password'?'reset-password':kind==='email'?'change-email':'rename-account',user_id:p.id,...(kind==='password'?{password:$('edit-value').value}:kind==='email'?{email:$('edit-value').value}:{name:$('edit-value').value})});
   if(ticket!==version)return;dialog.close();await load();status(kind==='password'?'Password set. Share it privately. The account can change it anytime.':'Account updated.');
  }catch(error){if(ticket===version)$('edit-error').textContent=error.message;}finally{saveBusy=false;$('edit-save').disabled=false;$('edit-cancel').disabled=false;}
 };
 function classPicker(p,memberships){
  const assigned=new Set(memberships.filter(m=>m.user_id===p.id).map(m=>m.class_id));
  const trigger=element('button',countLabel(),'sc-class-trigger');trigger.type='button';trigger.setAttribute('aria-label','Classes for '+p.display_name);trigger.setAttribute('aria-expanded','false');
  const pop=element('div',undefined,'sc-class-popover');pop.setAttribute('popover','auto');pop.id='classes-'+p.id;trigger.setAttribute('aria-controls',pop.id);
  const close=element('button','×','alnoor-dialog-x');close.type='button';close.setAttribute('aria-label','Close class assignments');close.onclick=()=>pop.hidePopover();const head=element('div',undefined,'alnoor-panel-head');head.append(element('strong','Assign classes'),close);pop.append(head,element('p','Tick to add · untick to remove','sc-muted'));
  function countLabel(){return assigned.size+' '+(assigned.size===1?'class':'classes')+' ▾';}
  const choices=getClasses().filter(c=>!c.archived||assigned.has(c.id));
  if(!choices.length)pop.append(element('p','Create a class first.','sc-muted'));
  for(const c of choices){const label=element('label',undefined,'sc-class-choice');const input=element('input');input.type='checkbox';input.checked=assigned.has(c.id);input.setAttribute('aria-label',c.name+' for '+p.display_name);label.append(input,element('span',c.name+(c.archived?' · Archived':'')));pop.append(label);
   input.onchange=async()=>{const next=input.checked;input.disabled=true;trigger.disabled=true;const ticket=version;
    try{await edge('chat-admin',{action:next?'assign':'remove',user_id:p.id,class_id:c.id});if(ticket!==version)return;if(next)assigned.add(c.id);else assigned.delete(c.id);trigger.textContent=countLabel();status('Class membership saved for '+p.display_name+'.');}
    catch(e){input.checked=!next;status(e.message||'Membership change failed',true);}finally{input.disabled=false;trigger.disabled=false;}
   };
  }
  const done=element('button','Close','alnoor-panel-done');done.type='button';done.onclick=()=>pop.hidePopover();pop.append(done);$('student-chat').append(pop);
  trigger.onclick=()=>{if(pop.matches(':popover-open')){pop.hidePopover();return;}closePopovers();const r=trigger.getBoundingClientRect();const width=Math.min(350,window.innerWidth-24);pop.style.width=width+'px';pop.style.left=Math.max(12,Math.min(r.left,window.innerWidth-width-12))+'px';const below=window.innerHeight-r.bottom-16;pop.style.top=(below>=180?r.bottom+6:Math.max(12,r.top-Math.min(320,r.top-16)))+'px';pop.style.maxHeight=Math.max(140,Math.min(320,below>=180?below:r.top-24))+'px';pop.showPopover();};
  pop.addEventListener('toggle',()=>trigger.setAttribute('aria-expanded',String(pop.matches(':popover-open'))));return trigger;
 }
 function accessControl(p){const wrap=element('label',undefined,'sc-access');const checkbox=element('input');checkbox.type='checkbox';checkbox.checked=p.active;checkbox.setAttribute('aria-label',(p.role==='admin'?'Admin':'Chat')+' access for '+p.display_name);const text=element('span',p.active?'Enabled':'Revoked',p.active?'sc-enabled':'sc-disabled');wrap.append(checkbox,text);
  checkbox.onchange=async()=>{const next=checkbox.checked;checkbox.disabled=true;const ticket=version;if(!await smartConfirm((next?'Restore':'Revoke all')+' '+(p.role==='admin'?'Teacher Admin':'chat')+' access for '+p.display_name+'?',{title:next?'Restore access?':'Revoke access?',kind:next?'confirm':'danger',confirmText:next?'Restore access':'Revoke access'})||ticket!==version||!checkbox.isConnected){checkbox.checked=!next;checkbox.disabled=false;return;}
   try{const response=await edge('chat-admin',{action:next?'restore':'revoke',user_id:p.id});if(ticket!==version)return;p.active=next;text.textContent=next?'Enabled':'Revoked';text.className=next?'sc-enabled':'sc-disabled';status(next?'Access restored. The account can log in again.':response.data?.auth_ban_applied===false?'Chat access revoked. Auth ban failed; database access remains blocked.':'Access revoked. Login and class chat are blocked.');}
   catch(e){checkbox.checked=!next;status(e.message||'Access change failed',true);}finally{checkbox.disabled=false;}
  };return wrap;
 }
 function languageCell(p){
  const cell=element('td',undefined,'se-language-cell');
  const select=element('select',undefined,'se-language-select');select.setAttribute('aria-label','DGT language for '+p.display_name);
  const options=[['','Not set'],['en','English'],['es','Spanish']];
  for(const [value,label] of options){const option=element('option',label);option.value=value;option.disabled=value==='';select.append(option);}
  let configured=['en','es'].includes(p.dgt_language)?p.dgt_language:null;let current=configured??(p.dgt_policy_active===true?'en':'');select.value=current;select.disabled=p.dgt_policy_active!==true;if(select.disabled)select.title='DGT policy activation pending';
  select.onchange=async()=>{
   const next=select.value;if(!['en','es'].includes(next)||next===current){select.value=current;return;}
   const ticket=version;select.disabled=true;
   try{
    const confirmed=await smartConfirm('Change '+p.display_name+' to '+(next==='en'?'English':'Spanish')+' as the account DGT language? This applies to current and future assigned DGT courses. Course access, expiry and results stay unchanged.',{title:'Change DGT language?',kind:'policy',confirmText:'Confirm change'});
    if(!confirmed||ticket!==version||!select.isConnected)return;
    const result=await edge('chat-admin',{action:'dgt-language-save',user_id:p.id,language:next,expected_language:configured});
    if(result?.data?.dgt_language!==next)throw Error('Language save not confirmed. Refresh the directory.');
    current=next;configured=next;p.dgt_language=next;status('DGT language saved for '+p.display_name+'.');
   }catch(e){if(ticket===version)await smartNotice(e.message||'Language change failed.',{title:'Language policy',kind:'policy'});}
   finally{select.value=current;select.disabled=false;}
  };
  cell.append(select);return cell;
 }
 function renderAccounts(container,accounts,memberships,kind,hasMore,page,total=null){
  if(kind==='students'){closePopovers();document.querySelectorAll('.sc-class-popover').forEach(p=>p.remove());}
  container.replaceChildren();const table=element('table',undefined,'sc-account-table'+(kind==='students'?' sc-course-table':''));table.setAttribute('aria-label',kind==='teachers'?'Teacher Admin accounts':'Student accounts');const head=element('thead'),hr=element('tr');
  for(const title of ['Name','Email','Password',kind==='teachers'?'Role':'Classes',...(kind==='students'?['Courses','Language']:[]),kind==='teachers'?'Admin access':'Chat access',...(kind==='students'?['Devices']:[]),'Actions']){
   const th=element('th',title);hr.append(th);
   if(title==='Devices'&&kind==='students'&&isOwner){
    const bulk=element('select');bulk.title='Device policy for all students (R = restricted, U = unrestricted)';bulk.setAttribute('aria-label','Bulk device policy for all students');bulk.style.width='116px';bulk.style.minWidth='116px';bulk.style.maxWidth='116px';bulk.style.margin='0';
    for(const [value,label] of [['','⚙ Devices'],['disable','Restrict all · 1 Device'],['unlimited','Unrestrict all · Unlimited']]){const opt=element('option',label);opt.value=value;bulk.append(opt);}
    bulk.onchange=async()=>{
     const operation=bulk.value;bulk.value='';if(!operation||bulk.disabled)return;bulk.disabled=true;
     try{
      const message=operation==='disable'?'Restrict ALL existing students (all pages and search results) to one browser? Excess registrations will be removed; the active browser is kept when present, otherwise the most recent.':'Allow unlimited registered browsers for ALL existing students, including those outside the current page? One active session remains enforced. New students still default to one browser.';
      if(!await smartConfirm(message,{title:'Bulk device policy',kind:'policy',confirmText:'Apply to ALL students'}))return;
      const r=await edge('chat-admin',{action:'student-device-bulk',operation,confirmation:'ALL STUDENTS'});
      if(!Number.isInteger(r.data?.updated)||r.data.operation!==operation)throw Error('Bulk result not confirmed. Refresh before retrying.');
      await loadStudents();status('Device policy updated for '+r.data.updated+' students.');
     }catch(e){status(e.message,true);}finally{bulk.disabled=false;}
    };th.replaceChildren(bulk);th.style.verticalAlign='middle';
   }
  }head.append(hr);const body=element('tbody');
  for(const p of accounts){const row=element('tr');row.dataset.accountId=p.id;
   const name=element('td'),email=element('td'),password=element('td'),classes=element('td'),access=element('td');
   if(p.is_owner){name.append(element('strong',p.display_name));email.append(element('span',p.email));password.append(element('span','Use Change password','sc-muted'));classes.append(element('span','Owner','sc-owner-badge'));access.append(element('span','Protected','sc-enabled'));}
   else{name.append(button(p.display_name,()=>openEditor(p,'name'),'sc-text-edit'));email.append(button(p.email||'Set email',()=>openEditor(p,'email'),'sc-text-edit'));password.append(button('Reset password',()=>openEditor(p,'password'),'sc-small-button'));classes.append(kind==='teachers'?element('span','Teacher Admin','sc-muted'):classPicker(p,memberships));access.append(accessControl(p));}
   const actions=element('td');if(p.is_owner)actions.append(element('span','—','sc-muted'));else{const menu=element('select');menu.className='sc-account-actions';menu.setAttribute('aria-label','Actions for '+p.display_name);const placeholder=element('option','Actions ▾');placeholder.value='';const remove=element('option','Delete account…');remove.value='delete';menu.append(placeholder,remove);menu.onchange=()=>{if(menu.value==='delete')openDeletion({kind:'account',p});menu.value='';};actions.append(menu);}
   row.append(name,email,password,classes);if(kind==='students'){const courses=element('td');courses.append(coursePicker(p,{edge,status,element}));row.append(courses,languageCell(p));}row.append(access);if(kind==='students')row.append(createDeviceCell(p,{edge,element}));row.append(actions);body.append(row);
  }
  if(!accounts.length){const row=element('tr'),cell=element('td','No '+(kind==='teachers'?'Teacher Admins':'students')+' on this page.');cell.colSpan=kind==='students'?9:6;row.append(cell);body.append(row);}
  table.append(head,body);const scroll=element('div',undefined,'sc-table-scroll');scroll.append(table);container.append(scroll);
  const pager=element('div',undefined,'sc-pager');const prev=button('Previous',async()=>{if(kind==='students'){studentPage--;await loadStudents();}else{teacherPage--;await load();}});prev.disabled=page===0;const next=button('Next',async()=>{if(kind==='students'){studentPage++;await loadStudents();}else{teacherPage++;await load();}});next.disabled=!hasMore;pager.append(prev,element('span','Page '+(page+1)+(kind==='students'&&Number.isInteger(total)?' / '+Math.max(1,Math.ceil(total/25)):''),'sc-muted'),next);container.append(pager);
 }
 async function loadStudents(){
  const ticket=version,generation=++studentGeneration,page=studentPage,search=studentSearch;
  searchNote.textContent='Loading students…';$('admin-students').querySelectorAll('.sc-pager button').forEach(b=>b.disabled=true);
  try{
   const response=await edge('chat-admin',{action:'list-accounts',kind:'students',page,search});
   if(ticket!==version)return null;
   const data=response.data;
   if(generation!==studentGeneration)return data;
   if(!data.accounts.length&&page>0){studentPage=Math.max(0,Math.ceil((data.total??0)/25)-1);return await loadStudents();}
   isOwner=data.is_owner===true;
   renderAccounts($('admin-students'),data.accounts,data.memberships,'students',data.has_more,page,data.total);
   searchNote.textContent=Number.isInteger(data.total)?data.total+(search?' matching students':' students'):'';
   return data;
  }catch(e){if(ticket!==version||generation!==studentGeneration)return null;searchNote.textContent=e.message||'Student search failed.';const retry=button('Retry',loadStudents);$('admin-students').replaceChildren(retry);throw e;}
 }
 function changeSearch(){clearTimeout(searchTimer);studentGeneration++;studentSearch=searchInput.value.trim();studentPage=0;closePopovers();$('admin-students').replaceChildren();searchNote.textContent='Searching students…';searchTimer=setTimeout(()=>loadStudents().catch(e=>status(e.message,true)),300);}
 searchInput.addEventListener('input',changeSearch);
 $('sc-student-search-clear').onclick=()=>{searchInput.value='';changeSearch();searchInput.focus();};
 async function load(){const ticket=version;const data=await loadStudents();if(ticket!==version)return;if(data){isOwner=data.is_owner;$('pricing-admin-open').hidden=!isOwner;$('home-content-open').hidden=!isOwner;$('owner-panel').hidden=!isOwner;$('owner-badge').hidden=!isOwner;}
  const selectedClasses=new Set([...$('student-classes').querySelectorAll('input:checked')].map(x=>x.value));$('admin-classes').replaceChildren();$('student-classes').replaceChildren();
  const wrapper=element('div',undefined,'sc-class-table-wrap');wrapper.tabIndex=0;wrapper.setAttribute('role','region');wrapper.setAttribute('aria-label','Class management');const table=element('table',undefined,'sc-class-table'),head=element('thead'),heading=element('tr');for(const title of ['Class name','Admin/Teacher Voice','Student Voice','Image Upload','Actions']){const th=element('th',title);th.scope='col';heading.append(th);}head.append(heading);const tbody=element('tbody');table.append(head,tbody);wrapper.append(table);$('admin-classes').append(wrapper);
  for(const c of getClasses()){
   const row=element('tr');const name=element('th',c.name);name.scope='row';if(c.archived)name.append(element('small','Archived','sc-pending'));row.append(name);
   for(const [setting,title] of [['teacher_voice','Admin/Teacher Voice'],['student_voice','Student Voice'],['image_upload','Image Upload']]){const cell=element('td'),label=element('label'),input=element('input');input.type='checkbox';input.checked=!!c[setting];input.setAttribute('aria-label',title+' for '+c.name);const text=element('span',input.checked?'ON':'OFF');input.onchange=async()=>{const enabled=input.checked;input.disabled=true;try{await edge('chat-admin',{action:'media-settings',class_id:c.id,setting,enabled});c[setting]=enabled;text.textContent=enabled?'ON':'OFF';status(title+' '+(enabled?'enabled':'disabled')+' for '+c.name+'.');window.dispatchEvent(new Event('chat:refresh-admin'));}catch(e){input.checked=!enabled;status(e.message,true);}finally{input.disabled=false;}};label.append(input,text);cell.append(label);row.append(cell);}
   const actions=element('td'),menu=element('select');menu.setAttribute('aria-label','Class actions for '+c.name);for(const [value,text] of [['','Actions ▾'],['rename','Rename'],['archive',c.archived?'Reopen':'Archive'],...(isOwner?[['delete','Delete class…']]:[])]){const option=element('option',text);option.value=value;menu.append(option);}menu.onchange=async()=>{const action=menu.value;menu.value='';menu.disabled=true;try{if(action==='rename'){const name=await smartPrompt('Class name',c.name);if(name===null||!menu.isConnected)return;await edge('chat-admin',{action:'rename-class',class_id:c.id,name});}else if(action==='archive'){if(!await smartConfirm((c.archived?'Reopen':'Archive')+' '+c.name+'?',{title:c.archived?'Reopen class?':'Archive class?',confirmText:c.archived?'Reopen':'Archive'})||!menu.isConnected)return;await edge('chat-admin',{action:'archive-class',class_id:c.id,archived:!c.archived});}else if(action==='delete'){const response=await edge('chat-admin',{action:'preview-delete-class',class_id:c.id});openDeletion({kind:'class',preview:response.data});return;}else return;window.dispatchEvent(new Event('chat:refresh-admin'));}catch(e){status(e.message,true);}finally{menu.disabled=false;}};actions.append(menu);row.append(actions);tbody.append(row);
   if(!c.archived){const label=element('label'),input=element('input');input.type='checkbox';input.value=c.id;input.name='class';input.checked=selectedClasses.has(c.id);label.append(input,document.createTextNode(' '+c.name));$('student-classes').append(label);}
  }
  if(isOwner){const selected=$('cleanup-class').value;$('cleanup-class').replaceChildren();for(const c of getClasses()){const o=element('option',c.name+(c.archived?' · Archived':''));o.value=c.id;$('cleanup-class').append(o);}if(getClasses().some(c=>c.id===selected))$('cleanup-class').value=selected;const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());$('cleanup-date').max=today;const result=await edge('chat-admin',{action:'list-accounts',kind:'teachers',page:teacherPage});if(ticket!==version)return;renderAccounts($('admin-teachers'),result.data.accounts,[],'teachers',result.data.has_more,teacherPage);}
 }
 $('teacher-form').onsubmit=async e=>{e.preventDefault();if(!isOwner)return;const submit=e.submitter;if(submit.disabled)return;submit.disabled=true;try{await edge('chat-admin',{action:'create-teacher',name:$('teacher-name').value,email:$('teacher-email').value,password:$('teacher-password').value});$('teacher-form').reset();await load();status('Teacher Admin created. Rights remain until you revoke them. Share initial login details privately.');}catch(e){status(e.message,true);}finally{submit.disabled=false;}};
 window.addEventListener('resize',closePopovers);
 function setPages(s,t){studentPage=Number.isSafeInteger(s)&&s>=0&&s<=100000?s:0;teacherPage=Number.isSafeInteger(t)&&t>=0&&t<=100000?t:0;}
 return {load,reset,getPages:()=>({studentPage:studentSearch?0:studentPage,teacherPage}),setPages,restorePages:async(s,t)=>{setPages(s,t);if(studentPage||teacherPage)await load();}};
}
