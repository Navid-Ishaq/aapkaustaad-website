// Reusable asynchronous notice, confirmation and text input. No native API overrides.
let pending=Promise.resolve();
function show(options){
 return new Promise(resolve=>{
  const {title='System notice',message='',kind='info',confirmText='Continue',value}=options;
  const d=document.createElement('dialog');d.className='alnoor-smart-dialog';d.dataset.kind=kind;
  const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const head=make('div','AL NOOR · System Notice','asd-head');
  const close=make('button','×','alnoor-dialog-x');close.type='button';close.setAttribute('aria-label','Close dialog');close.onclick=()=>d.close();head.append(close);
  const body=make('div',undefined,'asd-body');const h=make('h2',title);h.id='asd-title';d.setAttribute('aria-labelledby',h.id);
  const msg=make('p',message);msg.id='asd-message';d.setAttribute('aria-describedby',msg.id);
  const symbol=make('span',({success:'✓',error:'!',warning:'!',confirm:'?',danger:'!',policy:'◆',info:'i'})[kind]||'i','asd-symbol');symbol.setAttribute('aria-hidden','true');
  body.append(symbol,h,msg);let input;
  if(value!==undefined){input=make('input');input.type='text';input.value=value;input.maxLength=100;input.setAttribute('aria-label',title);body.append(input);if(options.requiredText){input.placeholder='Type '+options.requiredText;input.setAttribute('aria-label','Type '+options.requiredText+' to confirm');}}
  const actions=make('div',undefined,'asd-actions');const button=(text,cls)=>{const b=make('button',text,cls);b.type='button';return b;};
  const cancel=button('Cancel','asd-cancel'),ok=button(confirmText,'asd-ok');const isNotice=options.notice===true;
  if(!isNotice)actions.append(cancel);actions.append(ok);body.append(actions);d.append(head,body,make('div','www.aapkaustaad.com','asd-footer'));
  let result=input?null:false;const previous=document.activeElement;
  cancel.onclick=()=>d.close();if(options.requiredText){ok.disabled=true;input.addEventListener('input',()=>{ok.disabled=input.value!==options.requiredText;});}ok.onclick=()=>{if(options.requiredText&&input.value!==options.requiredText)return;result=input?input.value:true;d.close();};
  d.addEventListener('keydown',e=>{e.stopPropagation();if(input&&e.key==='Enter'){e.preventDefault();ok.click();}});
  d.addEventListener('cancel',e=>{e.preventDefault();d.close();});
  d.addEventListener('close',()=>{d.remove();if(previous?.isConnected)previous.focus({preventScroll:true});resolve(result);},{once:true});
  document.body.append(d);try{d.showModal();(input||(isNotice?ok:cancel)).focus();}catch{d.remove();resolve(result);}
 });
}
function queue(options){const result=pending.then(()=>show(options));pending=result.catch(()=>{});return result;}
export const smartConfirm=(message,options={})=>queue({title:'Please confirm',kind:'confirm',message,...options});
export const smartNotice=(message,options={})=>queue({title:'System notice',kind:'info',message,confirmText:'Understood',notice:true,...options});
export const smartPrompt=(title,value='')=>queue({title,message:'Enter the new name.',value,confirmText:'Save name'});
export const smartDelete=(message)=>queue({title:'Permanent deletion',kind:'danger',message,value:'',requiredText:'DELETE',confirmText:'Delete permanently'});
