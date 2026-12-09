import {smartConfirm} from './smart-dialog.js?v=4188';

export async function openDevicePanel(student,{edge,element,onState,chooseKeep=false}){
  const action=(operation,extra={})=>edge('chat-admin',{
    action:'student-device-security',user_id:student.id,operation,...extra
  }).then(response=>response.data);
  const dialog=element('dialog',undefined,'sc-course-dialog sc-device-dialog');
  dialog.setAttribute('aria-label','Device security for '+student.display_name);
  document.getElementById('student-chat').append(dialog);
  dialog.addEventListener('close',()=>{dialog.remove();},{once:true});
  const head=element('h2','Device security · '+student.display_name);
  const form=element('fieldset');
  const note=element('p','Loading registered browsers…','sc-muted');
  note.setAttribute('role','status');
  const close=element('button','Close','alnoor-panel-done');
  close.type='button';close.onclick=()=>dialog.close();
  dialog.append(head,form,note,close);
  dialog.addEventListener('cancel',e=>{if(form.disabled)e.preventDefault();});
  dialog.showModal();
  const closed=new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}));
  let state;
  const date=value=>new Date(value).toLocaleString();
  function draw(){
    form.replaceChildren();
    if(typeof state.unlimited!=='boolean')throw Error('Updated device backend required.');
    const policy=state.unlimited?'unlimited':state.allow_second?'enable':'disable';
    const label=element('label','Device allowance '),allow=element('select');
    for(const [value,text] of [['disable','1 Device · R'],['enable','2 Devices · R'],['unlimited','Unlimited · U']]){
      const option=element('option',text);option.value=value;allow.append(option);
    }
    allow.value=policy;allow.setAttribute('aria-label','Device allowance');label.append(allow);form.append(label,element('p',state.devices.length+' registered · '+(policy==='unlimited'?'Unlimited':policy==='enable'?'2':'1')+' allowed. One active session remains enforced.'));
    const keep=element('select');
    if(state.devices.length>1){
      const choose=element('label','Browser to keep when selecting 1 Device · R ');
      const placeholder=element('option','Choose a browser');placeholder.value='';keep.append(placeholder);choose.append(keep);form.append(choose);
    }
    allow.onchange=()=>{
      const operation=allow.value;allow.value=policy;if(operation===policy)return;
      const id=state.devices.length===1?state.devices[0].id:keep.value;
      if(operation==='disable'&&state.devices.length>1&&!id){note.textContent='Choose the browser to keep first, then select 1 Device · R.';keep.focus();return;}
      const message=operation==='unlimited'?'Allow unlimited registered browsers for this student? Only one active session remains allowed.':operation==='enable'?'Allow two browsers? If necessary, retain the active browser and most recent registrations; remove excess registrations.':'Keep the selected registration and limit this student to one browser?';
      change(operation,message,operation==='disable'?(id||null):null);
    };
    function control(text,fn){
      const button=element('button',text,'sc-small-button');button.type='button';button.onclick=fn;return button;
    }
    for(const device of state.devices){
      const name=device.description+' · '+device.id.slice(0,8);
      const option=element('option',name);option.value=device.id;keep.append(option);
      const row=element('section',undefined,'sc-course-item');
      row.append(element('strong',name),element('p',device.active?'Session active':'Session inactive',device.active?'sc-device-active':'sc-device-inactive'),
        element('p','Registered '+date(device.registered)+' · Last login '+date(device.last_login)),
        control('Remove browser',()=>change('remove','Remove '+name+'? Its active session will end.',device.id)));
      form.append(row);
    }
    if(state.devices.length)form.append(control('Reset registrations',()=>change('reset','Remove all browser registrations? The next successful login can register a new browser.')));
    if(state.devices.some(d=>d.active))form.append(control('Force logout',()=>change('logout','End the current session? The student can sign in again on an approved browser.')));
  }
  async function change(operation,message,device_id=null){
    if(form.disabled)return;
    form.disabled=true;close.disabled=true;
    try{
      if(!await smartConfirm(message,{title:'AL-NOOR device security',kind:'policy',confirmText:'Confirm change'})||!dialog.open)return;
      state=await action(operation,{device_id,revision:state.revision});
      onState?.(state);
      if(dialog.open){draw();note.textContent='Device settings saved.';}
    }catch(error){note.textContent=error.message;}finally{form.disabled=false;close.disabled=false;}
  }
  try{state=await action('list');if(dialog.open){draw();onState?.(state);note.textContent=chooseKeep?'Choose the browser to keep, then select 1 Device · R.':'';}}
  catch(error){note.textContent=error.message;}
  await closed;
}

// Limit background list requests to three at a time; skip rows removed by paging.
const deviceReads=[];
let activeReads=0;
function drainDeviceReads(){
  while(activeReads<3&&deviceReads.length){
    const task=deviceReads.shift();activeReads++;
    Promise.resolve().then(task).finally(()=>{activeReads--;drainDeviceReads();});
  }
}
export function createDeviceCell(student,{edge,element}){
  const cell=element('td',undefined,'sc-device-cell');
  const select=element('select',undefined,'sc-small-button sc-device-manage');
  select.style.maxWidth='118px';select.setAttribute('aria-label','Device allowance for '+student.display_name);select.disabled=true;cell.append(select);
  let busy=false,state=null;
  const action=(operation,extra={})=>edge('chat-admin',{action:'student-device-security',user_id:student.id,operation,...extra}).then(r=>r.data);
  function draw(next){
    if(!next||typeof next.unlimited!=='boolean'||!Array.isArray(next.devices)||!Number.isSafeInteger(next.revision))throw Error('Device policy unavailable');
    state=next;select.replaceChildren();
    for(const [value,text] of [['disable','1 Device · R'],['enable','2 Devices · R'],['unlimited','Unlimited · U'],['manage','Manage browsers…']]){
      const option=element('option',text);option.value=value;select.append(option);
    }
    select.value=next.unlimited?'unlimited':next.allow_second?'enable':'disable';select.title='R = Restricted; U = Unrestricted. One active session remains allowed.';
  }
  async function refresh(){
    if(!cell.isConnected)return;
    try{draw(await action('list'));}catch(e){state=null;select.replaceChildren();const retry=element('option','Retry');retry.value='retry';select.append(retry);const prompt=element('option','Reload device policy');prompt.value='reload';select.append(prompt);select.title=e.message||'Device status unavailable';}
    finally{select.disabled=busy;}
  }
  select.onchange=async()=>{
    if(busy)return;const operation=select.value;
    if(!state){await refresh();return;}
    const old=state.unlimited?'unlimited':state.allow_second?'enable':'disable';select.value=old;
    if(operation===old)return;
    busy=true;select.disabled=true;
    try{
      if(operation==='manage'||(operation==='disable'&&state.devices.length>1)){
        await openDevicePanel(student,{edge,element,onState:draw,chooseKeep:operation==='disable'});return;
      }
      const message=operation==='unlimited'?'Allow unlimited registered browsers for this student? One active session remains enforced.':operation==='enable'?'Allow two registered browsers? If necessary, retain the active browser and most recent registration, removing excess registrations.':'Limit this student to one registered browser?';
      if(!await smartConfirm(message,{title:'AL-NOOR device security',kind:'policy',confirmText:'Confirm change'}))return;
      draw(await action(operation,{device_id:operation==='disable'?(state.devices[0]?.id||null):null,revision:state.revision}));
    }catch(error){select.title=error.message;await refresh();window.alert(error.message||'Device policy update not confirmed.');}
    finally{busy=false;select.disabled=false;}
  };
  deviceReads.push(refresh);drainDeviceReads();return cell;
}
