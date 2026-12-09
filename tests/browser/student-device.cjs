// Offline UI integration. Every browser request is fulfilled locally or aborted.
// The in-memory backend is a fixture. SQL/RLS and GoTrue need separate staging tests.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const origin='http://127.0.0.1:41731',student=randomUUID();
const devices=new Map();
let active=null,allow=false,unlimited=false,revision=0;
const sdk=`export function createClient(url,key,{auth:o}){
  const session=async()=>JSON.parse(await o.storage.getItem(o.storageKey));
  const db={
    auth:{
      async signInWithPassword(){const s=await window.demoAuth();await o.storage.setItem(o.storageKey,JSON.stringify(s));return {data:{session:s}};},
      async getSession(){return {data:{session:await session()}};},
      async getUser(){return {data:{user:(await session())?.user}};},
      onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}};},
      async signOut({scope}){if(scope!=='local')throw Error('Global logout');o.storage.removeItem(o.storageKey);return {};}
    },
    rpc:async(name,args)=>({data:await window.demoRequest(name,{...args,session:await session()})}),
    functions:{invoke:async(name,{body})=>({data:await window.demoRequest(name,{...body,session:await session()})})},
    from(name){const q={
      select:()=>q,eq:()=>q,order:async()=>({data:[]}),
      single:async()=>({data:name==='chat_profiles'?{...(await session()).user,display_name:'Demo Student',active:true,role:'student'}:null})
    };return q;},
    channel(){return {on(){return this;},subscribe(cb){setTimeout(()=>cb('SUBSCRIBED'),0);return this;}};},
    removeChannel:async()=>{}
  };return db;
}`;
function sid(session){return session?.access_token.split('.')[1];}
function request(name,b){
  const token=sid(b.session);
  if(name==='student_session_status'){
    if(active&&token===active)return 'active';
    if(!b.p_fingerprint)return 'login_required';
    return devices.has(b.p_fingerprint)?(active?'session_ended':'signed_out'):'device_revoked';
  }
  if(name==='student_session_logout'){if(active===token)active=null;return null;}
  if(name==='student-device'){
    const fp=require('node:crypto').createHash('sha256').update(Buffer.from(b.key,'base64')).digest('hex');
    if(!unlimited&&!devices.has(fp)&&devices.size>=(allow?2:1))return {state:'device_limit'};
    devices.set(fp,{id:devices.get(fp)?.id||randomUUID(),description:b.mobile?'Chrome · Android':'Chrome · Windows',
      registered:'2026-12-05T09:00:00Z',last_login:'2026-12-05T10:00:00Z',token});
    active=token;revision++;return {state:'active'};
  }
  throw Error('Unexpected fixture operation '+name);
}
function admin(b){
  if(b.operation!=='list'){
    assert.equal(b.revision,revision);
    if(b.operation==='unlimited'){allow=true;unlimited=true;}
    else if(b.operation==='enable'){allow=true;unlimited=false;const keep=[...devices.entries()].sort((a,b)=>Number(b[1].token===active)-Number(a[1].token===active)).slice(0,2).map(([fp])=>fp);for(const fp of devices.keys())if(!keep.includes(fp))devices.delete(fp);}
    else if(b.operation==='disable'||b.operation==='remove'){
      if(b.operation==='disable'){allow=false;unlimited=false;}
      for(const [fp,d] of devices)if(b.operation==='disable'?d.id!==b.device_id:d.id===b.device_id){
        if(d.token===active)active=null;devices.delete(fp);
      }
    }else if(b.operation==='reset'){devices.clear();active=null;}
    else if(b.operation==='logout')active=null;
    else throw Error('Unexpected admin operation');
    revision++;
  }
  return {data:{allow_second:allow,unlimited,revision,devices:[...devices.values()].map(({token,...d})=>({...d,active:token===active}))}};
}
async function main(){
  const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome',headless:true});
  try{
    async function page(mobile=false){
      const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},serviceWorkers:'block'});
      await ctx.exposeFunction('demoAuth',()=>({user:{id:student},access_token:'demo.'+Buffer.from(JSON.stringify({session_id:randomUUID()})).toString('base64url')+'.fixture'}));
      await ctx.exposeFunction('demoRequest',(name,b)=>request(name,{...b,mobile}));
      await ctx.exposeFunction('demoAdmin',admin);
      await ctx.route('**/*',async route=>{
        const url=new URL(route.request().url()),p=url.pathname;
        if(url.hostname==='cdn.jsdelivr.net'&&p.includes('supabase-js'))return route.fulfill({contentType:'text/javascript',body:sdk,headers:{'Access-Control-Allow-Origin':'*'}});
        if(url.origin!==origin)return route.abort();
        if(p==='/student-chat-config.js')return route.fulfill({contentType:'text/javascript',body:'export const chatConfig={url:location.origin,publishableKey:"fixture"}'});
        if(p==='/functions/v1/learning'){
          const token=route.request().headers().authorization.split('.')[1];
          return route.fulfill(token===active?{json:{name:'Demo Student',teacher:false,courses:[]}}:{status:403,json:{code:'session_check'}});
        }
        if(p==='/admin-fixture')return route.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width, initial-scale=1">'+['site','student-chat','student-chat-theme','student-chat-courses','smart-dialog'].map(name=>'<link rel="stylesheet" href="/'+name+'.css">').join('')+'<main id="student-chat"><h1>AL-NOOR Student Administration</h1></main>'});
        const rel=p==='/learning/'?'learning/index.html':p.slice(1);
        if(!/^(?:learning\/)?[\w.-]+\.(?:html|js|css|png)$/.test(rel))return route.abort();
        const file=path.join(root,rel);if(!fs.existsSync(file))return route.abort();
        return route.fulfill({path:file});
      });
      return ctx.newPage();
    }
    async function login(p){
      await p.goto(origin+'/learning/');
      await p.locator('[name=email]').fill('demo@example.invalid');
      await p.locator('[name=password]').fill('demo-only');
      await p.getByRole('button',{name:'Sign in'}).click();
    }
    const welcome=p=>p.getByText('Welcome, Demo Student').waitFor();
    const denied=(p,text)=>p.locator('#learning-alert[open]').getByText(text,{exact:false}).waitFor();
    const laptop=await page(),mobile=await page(true),third=await page();
    await laptop.goto(origin+'/admin-fixture');
    await laptop.evaluate(async()=>{
      const {secureAuthOptions}=await import('/student-security.js');
      const {storage,storageKey}=secureAuthOptions(),legacy=JSON.stringify({access_token:'synthetic-legacy-bearer'});
      sessionStorage.setItem('alnoor-private-class-chat',legacy);
      if(await storage.getItem(storageKey)!==legacy||sessionStorage.getItem('alnoor-private-class-chat')!==null||
        sessionStorage.getItem(storageKey).includes('synthetic-legacy-bearer'))throw Error('Legacy session migration failed');
      storage.removeItem(storageKey);
    });
    await login(laptop);await welcome(laptop);
    const encrypted=await laptop.evaluate(()=>Object.values(sessionStorage).join(' '));
    assert.ok(!encrypted.includes('access_token')&&!encrypted.includes('.fixture'));
    await laptop.reload();await welcome(laptop);
    await login(mobile);await denied(mobile,'Device limit reached.');
    await laptop.reload();await welcome(laptop);
    console.log('PASS first registration, encrypted refresh, denied login preserves first session');
    const panel=await page();
    async function open(p){
      await p.goto(origin+'/admin-fixture');
      await p.evaluate(async()=>{
        const {openDevicePanel}=await import('/student-security-panel.js');
        const element=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
        void openDevicePanel({id:'demo',display_name:'Demo Student'},{edge:(_,b)=>window.demoAdmin(b),element});
      });
    }
    await open(panel);
    await panel.getByLabel('Device allowance',{exact:true}).selectOption('enable');await panel.getByText('Confirm change',{exact:true}).click();
    await panel.getByText('Device settings saved.').waitFor();
    await login(mobile);await welcome(mobile);
    await laptop.evaluate(()=>window.dispatchEvent(new Event('online')));await denied(laptop,'another approved device');
    await login(laptop);await welcome(laptop);
    await mobile.reload();await denied(mobile,'another approved device');
    await login(third);await denied(third,'Device limit reached.');
    await laptop.reload();await welcome(laptop);
    console.log('PASS bidirectional replacement, reconnect, third browser denial');
    await open(panel);
    const folder=path.join(root,'docs/security');
    if(process.env.ALNOOR_CAPTURE_DEMO==='1')await panel.locator('dialog').screenshot({path:path.join(folder,'R4.19.5-desktop.png')});
    const small=await page(true);await open(small);
    const bounds=await small.locator('dialog').boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=391);
    if(process.env.ALNOOR_CAPTURE_DEMO==='1')await small.locator('dialog').screenshot({path:path.join(folder,'R4.19.5-mobile.png')});
    await panel.getByLabel('Device allowance',{exact:true}).selectOption('disable');await panel.getByText('Choose the browser to keep first, then select 1 Device · R.').waitFor();
    await panel.getByLabel('Browser to keep when selecting 1 Device · R',{exact:false}).selectOption({index:2});
    await panel.getByLabel('Device allowance',{exact:true}).selectOption('disable');await panel.getByText('Confirm change',{exact:true}).click();
    await panel.getByText('1 registered · 1 allowed. One active session remains enforced.').waitFor();
    await laptop.reload();await denied(laptop,'device authorization has been removed');
    await login(mobile);await welcome(mobile);await open(panel);
    await panel.getByText('Force logout',{exact:true}).click();await panel.getByText('Confirm change',{exact:true}).click();
    await panel.getByText('Session inactive',{exact:true}).waitFor();
    await mobile.reload();await denied(mobile,'Your session has ended.');
    await panel.getByText('Reset registrations',{exact:true}).click();await panel.getByText('Confirm change',{exact:true}).click();
    await panel.getByText('0 registered · 1 allowed. One active session remains enforced.').waitFor();
    await login(third);await welcome(third);await open(panel);
    await panel.getByText('Remove browser',{exact:true}).click();await panel.getByText('Confirm change',{exact:true}).click();
    await panel.getByText('0 registered · 1 allowed. One active session remains enforced.').waitFor();
    await open(panel);
    await panel.getByLabel('Device allowance',{exact:true}).selectOption('unlimited');await panel.getByText('Confirm change',{exact:true}).click();
    await panel.getByText('Device settings saved.').waitFor();
    await login(laptop);await welcome(laptop);await login(mobile);await welcome(mobile);await login(third);await welcome(third);
    assert.equal(devices.size,3);await laptop.reload();await denied(laptop,'another approved device');
    await open(panel);await panel.getByLabel('Device allowance',{exact:true}).selectOption('enable');await panel.getByText('Confirm change',{exact:true}).click();
    await panel.getByText('Device settings saved.').waitFor();assert.equal(devices.size,2);await third.reload();await welcome(third);
    await panel.getByText('Reset registrations',{exact:true}).click();await panel.getByText('Confirm change',{exact:true}).click();
    await panel.getByText('Device settings saved.').waitFor();
    console.log('PASS desktop/mobile panel, keep selection, removal, reset, replacement, force logout and unlimited registration with single session');
    const chat=await page();await chat.goto(origin+'/student-chat.html');
    await chat.locator('#login-email').fill('demo@example.invalid');
    await chat.locator('#login-password').fill('demo-only');
    await chat.locator('#login-form button[type=submit]').click();
    await chat.locator('#welcome').getByText('Welcome, Demo Student').waitFor();
    await chat.goto(origin+'/learning/');await welcome(chat);
    await chat.goto(origin+'/student-chat.html');await chat.locator('#workspace').waitFor();
    await chat.locator('#logout').click();await chat.locator('#login-panel').waitFor();
    assert.equal(active,null);
    console.log('PASS actual Chat sign-in, navigation between Chat and Learning, tab restore and session-scoped logout');
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
