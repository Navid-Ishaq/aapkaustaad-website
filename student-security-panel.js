import {smartConfirm} from './smart-dialog.js?v=4188';

export async function openDevicePanel(student,{edge,element}){
  const action=(operation,extra={})=>edge('chat-admin',{
    action:'student-device-security',user_id:student.id,operation,...extra
  }).then(response=>response.data);
  const dialog=element('dialog',undefined,'sc-course-dialog sc-device-dialog');
  dialog.setAttribute('aria-label','Device security for '+student.display_name);
  document.getElementById('student-chat').append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  const head=element('h2','Device security · '+student.display_name);
  const form=element('fieldset');
  const note=element('p','Loading registered browsers…','sc-muted');
  note.setAttribute('role','status');
  const close=element('button','Close','alnoor-panel-done');
  close.type='button';close.onclick=()=>dialog.close();
  dialog.append(head,form,note,close);
  dialog.showModal();
  let state;
  const date=value=>new Date(value).toLocaleString();
  function draw(){
    form.replaceChildren();
    const label=element('label'),allow=element('input');
    allow.type='checkbox';allow.checked=state.allow_second;
    label.append(allow,document.createTextNode(' Allow Second Device'));
    form.append(label,element('p',state.devices.length+' registered of '+(allow.checked?2:1)+' allowed.'));
    const keep=element('select');
    if(allow.checked&&state.devices.length>1){
      const choose=element('label','Browser to keep when disabling the allowance ');
      const placeholder=element('option','Choose a browser');placeholder.value='';
      keep.append(placeholder);choose.append(keep);form.append(choose);
    }
    allow.onchange=()=>{
      const enabled=allow.checked;
      allow.checked=state.allow_second;
      const id=state.devices.length===1?state.devices[0].id:keep.value;
      if(!enabled&&state.devices.length>1&&!id){note.textContent='Choose the browser to keep first.';keep.focus();return;}
      change(enabled?'enable':'disable',enabled?'Allow a second browser for this student?':'Keep the selected registration and limit this student to one browser?',id||null);
    };
    function control(text,fn){
      const button=element('button',text,'sc-small-button');button.type='button';button.onclick=fn;return button;
    }
    for(const device of state.devices){
      const name=device.description+' · '+device.id.slice(0,8);
      const option=element('option',name);option.value=device.id;keep.append(option);
      const row=element('section',undefined,'sc-course-item');
      row.append(element('strong',name),element('p',device.active?'Session active':'Session inactive'),
        element('p','Registered '+date(device.registered)+' · Last login '+date(device.last_login)),
        control('Remove browser',()=>change('remove','Remove '+name+'? Its active session will end.',device.id)));
      form.append(row);
    }
    if(state.devices.length)form.append(control('Reset registrations',()=>change('reset','Remove all browser registrations? The next successful login can register a new browser.')));
    if(state.devices.some(d=>d.active))form.append(control('Force logout',()=>change('logout','End the current session? The student can sign in again on an approved browser.')));
  }
  async function change(operation,message,device_id=null){
    if(form.disabled)return;
    form.disabled=true;
    try{
      if(!await smartConfirm(message,{title:'AL-NOOR device security',kind:'policy',confirmText:'Confirm change'})||!dialog.open)return;
      state=await action(operation,{device_id,revision:state.revision});
      if(dialog.open){draw();note.textContent='Device settings saved.';}
    }catch(error){note.textContent=error.message;}finally{form.disabled=false;}
  }
  try{state=await action('list');if(dialog.open){draw();note.textContent='';}}
  catch(error){note.textContent=error.message;}
}
