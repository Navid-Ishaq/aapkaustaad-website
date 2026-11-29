(()=>{
 const get=id=>document.getElementById(id), list=get('class-list'), status=get('status'), sidebar=get('class-sidebar'), messages=get('messages');
 if(!list||!status||!sidebar||!messages)return;
 const picker=document.createElement('select');picker.id='sc-class-picker';picker.setAttribute('aria-label','Quickly select a class');list.before(picker);
 const welcome=document.createElement('div');welcome.id='sc-chat-welcome';welcome.innerHTML='<div class="sc-welcome-inner"><div class="sc-welcome-emblem" aria-hidden="true">▤</div><h2>Welcome to your classroom</h2><p>Connect with your teachers and classmates, ask questions and learn together.</p><div class="sc-welcome-tip">← Choose a class to start your conversation</div></div>';messages.before(welcome);
 const buttons=()=>Array.from(list.querySelectorAll('button[aria-pressed]'));
 function syncPicker(){const rows=buttons();const options=[new Option('Choose a class…',''),...rows.map((b,i)=>new Option(b.getAttribute('aria-label')||b.textContent,String(i)))];picker.replaceChildren(...options);const selected=rows.findIndex(b=>b.getAttribute('aria-pressed')==='true');picker.value=selected<0?'':String(selected);picker.disabled=!rows.length;}
 picker.addEventListener('change',()=>{if(picker.value==='')return;const b=buttons()[Number(picker.value)];if(b&&!b.disabled){picker.blur();b.click();}});
 new MutationObserver(syncPicker).observe(list,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-pressed']});syncPicker();
 function syncStatus(){const routine=status.textContent.trim()==='You can change your password anytime from your account.'&&!status.classList.contains('sc-error');status.classList.toggle('sc-routine-password',routine);}
 new MutationObserver(syncStatus).observe(status,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class']});syncStatus();
})();
