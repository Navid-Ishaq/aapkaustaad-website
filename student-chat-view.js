export function setupChatView(){
 const get=id=>document.getElementById(id);
 const root=get('student-chat'),workspace=get('workspace'),panel=get('admin-panel'),password=get('password-panel'),toggle=get('admin-toggle');
 const layout=root.querySelector('.sc-layout'),form=get('message-form'),input=get('message-text');
 let wasChat=false,frame=0;
 function fit(){
  if(!root.classList.contains('sc-chat-mode')||!layout.getClientRects().length)return;
  const viewport=window.visualViewport;
  const bottom=viewport?viewport.height+viewport.offsetTop:window.innerHeight;
  const top=layout.getBoundingClientRect().top+window.scrollY;
  const height=Math.max(240,Math.floor(bottom-top-12));
  layout.style.setProperty('--sc-fit-height',height+'px');
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;fit();});}
 function sync(){
  const signedIn=!workspace.hidden,active=signedIn&&password.hidden,chat=active&&panel.hidden;
  root.classList.toggle('sc-signed-in',active);root.classList.toggle('sc-chat-mode',chat);root.classList.toggle('sc-management-mode',active&&!panel.hidden);
  toggle.textContent=panel.hidden?'Manage classes & students':'← Back to chat';
  if(chat&&!wasChat){window.scrollTo({top:0,behavior:'instant'});}
  wasChat=chat;schedule();
 }
 function focusMessage(){
  if(!root.classList.contains('sc-chat-mode')||form.hidden||!input.getClientRects().length||input.disabled||document.querySelector('dialog[open]')||document.documentElement.classList.contains('sc-restoring-navigation')||!matchMedia('(hover: hover) and (pointer: fine)').matches)return;
  const active=document.activeElement;
  if(active&&active!==document.body&&active!==input&&!get('class-list').contains(active)&&active!==toggle)return;
  input.focus({preventScroll:true});
 }
 const observer=new MutationObserver(sync);[workspace,panel,password].forEach(node=>observer.observe(node,{attributes:true,attributeFilter:['hidden']}));
 const resize=new ResizeObserver(schedule);[root.querySelector('.sc-heading'),root.querySelector('.sc-toolbar'),get('status'),layout,...document.querySelectorAll('body > header')].filter(Boolean).forEach(node=>resize.observe(node));
 window.addEventListener('resize',schedule);window.visualViewport?.addEventListener('resize',schedule);
 document.fonts?.ready.then(schedule);sync();
 return {fit:schedule,focusMessage};
}
