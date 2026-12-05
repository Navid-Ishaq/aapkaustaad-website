// The browser stores only non-exportable CryptoKeys in IndexedDB. A fresh
// tab retains the site's existing tab-scoped session and navigation behavior.
const originalKey='alnoor-private-class-chat';
const messages={
  device_limit:'Device limit reached. Please contact AL-NOOR Language Academy for device approval.',
  session_ended:'Your account has been signed in on another approved device. This session has ended.',
  device_revoked:'Your device authorization has been removed. Please contact AL-NOOR Language Academy.',
  inactive:'Your access is unavailable. Please contact AL-NOOR Language Academy.',
  login_required:'Please sign in again to verify this browser with AL-NOOR Language Academy.',
  signed_out:'Your session has ended. Please sign in again.'
};
const encode=bytes=>btoa(Array.from(new Uint8Array(bytes),b=>String.fromCharCode(b)).join(''));
const decode=str=>Uint8Array.from(atob(str),ch=>ch.charCodeAt(0));
let vault;
function openVault(){
  if(!vault)vault=new Promise((resolve,reject)=>{
    const request=indexedDB.open('alnoor-account-security',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('keys');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(Error('Allow browser storage to sign in.'));
  }).catch(error=>{vault=null;throw error;});
  return vault;
}
const keys=new Map();
async function storedKey(name,generate){
  if(!keys.has(name))keys.set(name,(async()=>{
    const db=await openVault();
    const existing=await new Promise((resolve,reject)=>{
      const request=db.transaction('keys').objectStore('keys').get(name);
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
    if(existing)return existing;
    const candidate=await generate();
    // Two tabs may generate simultaneously. Commit one shared winner.
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('keys','readwrite'),store=tx.objectStore('keys');
      const read=store.get(name);
      let winner;
      read.onsuccess=()=>{winner=read.result??candidate;if(!read.result)store.add(candidate,name);};
      tx.oncomplete=()=>resolve(winner);
      tx.onabort=()=>reject(tx.error||Error('Unable to register this browser.'));
    });
  })().catch(error=>{keys.delete(name);throw error;}));
  return keys.get(name);
}
const wrappingKey=()=>storedKey('session-wrap',()=>crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']));
const signingKey=user=>storedKey('device-sign-'+user,()=>crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']));

export function secureAuthOptions(){
  let tab=sessionStorage.getItem('alnoor-auth-tab');
  if(!tab){tab=crypto.randomUUID();sessionStorage.setItem('alnoor-auth-tab',tab);}
  const storageKey=originalKey+'-'+tab;
  const storage={
    async setItem(k,value){
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(k)},await wrappingKey(),new TextEncoder().encode(value));
      sessionStorage.setItem(k,encode(iv)+'.'+encode(data));
    },
    async getItem(k){
      const encrypted=sessionStorage.getItem(k);
      if(!encrypted){
        const legacy=k===storageKey && sessionStorage.getItem(originalKey);
        if(!legacy)return null;
        await storage.setItem(k,legacy);
        sessionStorage.removeItem(originalKey);
        return legacy;
      }
      const [iv,data]=encrypted.split('.');
      try{
        const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv),additionalData:new TextEncoder().encode(k)},await wrappingKey(),decode(data));
        return new TextDecoder().decode(plain);
      }catch{sessionStorage.removeItem(k);return null;}
    },
    removeItem(k){sessionStorage.removeItem(k);if(k===storageKey)sessionStorage.removeItem(originalKey);}
  };
  return {persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,storage,storageKey};
}

export function studentSecurity(db,notice){
  let user=null,channel=null,checking=null,lastCheck=0,ending=false,watch=false,checkAgain=false;
  const fpKey='alnoor-device-digest';
  const flash=sessionStorage.getItem('alnoor-security-notice');
  if(flash){sessionStorage.removeItem('alnoor-security-notice');queueMicrotask(()=>notice(flash));}
  async function state(){
    const {data,error}=await db.rpc('student_session_status',{p_fingerprint:sessionStorage.getItem(fpKey)});
    if(error){if(error.code==='PGRST301'||error.code==='PGRST303')return 'signed_out';throw Error('Unable to verify your session. Check your connection and retry.');}
    return data;
  }
  async function end(code){
    if(ending)return;
    ending=true;user=null;
    const message=messages[code]||messages.login_required;
    sessionStorage.setItem('alnoor-security-notice',message);
    // Hide any open questions, dialogs or chat while the SDK closes the session.
    document.documentElement.style.visibility='hidden';
    const leave=()=>{
      sessionStorage.removeItem(originalKey+'-'+sessionStorage.getItem('alnoor-auth-tab'));
      location.reload();
    };
    const deadline=setTimeout(leave,3000);
    try{await db.auth.signOut({scope:'local'});}finally{clearTimeout(deadline);leave();}
  }
  async function revalidate(force=false){
    if(!user||ending||document.hidden||(!force&&Date.now()-lastCheck<10000))return;
    if(checking){if(force)checkAgain=true;return checking;}
    lastCheck=Date.now();
    checking=state().then(async value=>{
      if(value!=='active'&&value!=='off')await end(value);
    }).finally(()=>{checking=null;if(checkAgain){checkAgain=false;checkInBackground(true);}});
    return checking;
  }
  // A transient network failure will be retried on foreground/reconnect.
  // Protected data requests always pass independent server authorization.
  const checkInBackground=(force=false)=>{revalidate(force).catch(()=>{});};
  const verifySoon=()=>checkInBackground();
  window.addEventListener('focus',verifySoon);
  window.addEventListener('online',()=>checkInBackground(true));
  window.addEventListener('pageshow',event=>{if(event.persisted)checkInBackground(true);});
  document.addEventListener('visibilitychange',verifySoon);
  setInterval(()=>{if(watch)verifySoon();},300000);
  async function authorize(session,fresh=false){
    if(!session)return;
    let value=await state();
    if(fresh&&value!=='off'&&value!=='inactive'){
      const pair=await signingKey(session.user.id);
      const key=await crypto.subtle.exportKey('raw',pair.publicKey);
      const jwt=JSON.parse(new TextDecoder().decode(decode(session.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))));
      const payload=new TextEncoder().encode('AL-NOOR device v1/'+session.user.id+'/'+jwt.session_id);
      const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,payload);
      const {data,error}=await db.functions.invoke('student-device',{body:{key:encode(key),signature:encode(signature)}});
      if(error)throw Error('Browser registration could not be verified. Please sign in again.');
      value=data.state;
      if(value==='active'){
        const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',key));
        sessionStorage.setItem(fpKey,Array.from(digest,b=>b.toString(16).padStart(2,'0')).join(''));
      }
    }
    if(value!=='off'&&value!=='active'){await end(value);throw Error(messages[value]||messages.login_required);}
    user=session.user.id;watch=value==='active';
    if(watch&&!channel){
      const verify=()=>checkInBackground(true);
      channel=db.channel('student-security-'+user)
        .on('postgres_changes',{event:'UPDATE',schema:'public',table:'student_security_events',filter:'student=eq.'+user},verify)
        .subscribe(status=>{if(status==='SUBSCRIBED')verify();});
    }
  }
  async function logout(){
    const {error}=await db.rpc('student_session_logout');
    if(error)throw Error('Logout could not be confirmed. Reconnect and try again.');
    user=null;watch=false;
    if(channel){await db.removeChannel(channel);channel=null;}
    const result=await db.auth.signOut({scope:'local'});
    if(result.error)throw result.error;
  }
  return {authorize,logout,revalidate};
}
