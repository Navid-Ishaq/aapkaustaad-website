// Fresh synthetic accounts on a separate, owner-designated staging project only.
// Uses the public project key. Credentials and responses are never logged.
import assert from 'node:assert/strict';
const env=process.env,ref=env.ALNOOR_STAGING_REF;
if(!/^[a-z0-9]{20}$/.test(ref||'')||ref==='wxgtrydzkrlimmlnvhdk')throw Error('An isolated staging project reference is required.');
for(const name of ['ALNOOR_STAGING_PUBLIC_KEY','ALNOOR_DEMO_PASSWORD','ALNOOR_DEMO_ADMIN_PASSWORD']){
  if(!env[name])throw Error('Missing '+name);
}
const url='https://'+ref+'.supabase.co';
const publicKey=env.ALNOOR_STAGING_PUBLIC_KEY;
if(!publicKey.startsWith('sb_publishable_') &&
  JSON.parse(Buffer.from(publicKey.split('.')[1]||'','base64url').toString()||'{}').role!=='anon')
  throw Error('Use the staging publishable key or legacy anon key.');
async function call(path,session,body){
  const headers={apikey:env.ALNOOR_STAGING_PUBLIC_KEY,'Content-Type':'application/json'};
  if(session)headers.Authorization='Bearer '+session.access_token;
  const r=await fetch(url+path,{method:body===undefined?'GET':'POST',headers,body:JSON.stringify(body),redirect:'error'});
  const data=await r.json();return {ok:r.ok,data,status:r.status};
}
async function required(path,session,body){
  const r=await call(path,session,body);
  if(!r.ok)throw Error(path.split('?')[0]+' returned HTTP '+r.status);
  return r.data;
}
const email='r4195-student@example.invalid',adminEmail='r4195-teacher@example.invalid';
const login=(teacher=false)=>required('/auth/v1/token?grant_type=password',null,{
  email:teacher?adminEmail:email,password:teacher?env.ALNOOR_DEMO_ADMIN_PASSWORD:env.ALNOOR_DEMO_PASSWORD
});
const rpc=(name,s,b={})=>required('/rest/v1/rpc/'+name,s,b);
const makeBrowser=()=>crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
async function claim(session,browser){
  const sid=JSON.parse(Buffer.from(session.access_token.split('.')[1],'base64url')).session_id;
  const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},browser.privateKey,
    new TextEncoder().encode('AL-NOOR device v1/'+session.user.id+'/'+sid));
  const raw=await crypto.subtle.exportKey('raw',browser.publicKey);
  return (await required('/functions/v1/student-device',session,{
    key:Buffer.from(raw).toString('base64'),signature:Buffer.from(signature).toString('base64')
  })).state;
}
const profile=s=>required('/rest/v1/chat_profiles?select=id&id=eq.'+s.user.id,s);
const home=s=>call('/functions/v1/learning',s,{action:'home'});
const learning=(s,action,extra)=>required('/functions/v1/learning',s,{action,...extra});
const status=s=>rpc('student_session_status',s);
const teacher=await login(true),first=await login();
assert.equal(teacher.user.email,adminEmail);assert.equal(first.user.email,email);
assert.equal(await status(teacher),'off');assert.equal(await status(first),'login_required','Enable staging enforcement first');
const operation=async(action,options={},actor=teacher)=>call('/functions/v1/chat-admin',actor,{
  action:'student-device-security',user_id:first.user.id,operation:action,...options
});
async function list(){const r=await operation('list');assert.ok(r.ok);return r.data.data;}
async function change(action,id){const {revision}=await list();const r=await operation(action,{revision,device_id:id});assert.ok(r.ok);return r.data.data;}
const initial=await list();
assert.deepEqual(initial.devices,[],'Use a fresh dedicated demo account');assert.equal(initial.allow_second,false);assert.equal(initial.unlimited,false);
const [a,b,c]=await Promise.all([makeBrowser(),makeBrowser(),makeBrowser()]);
const attempts=[];
try{
  assert.equal(await claim(first,a),'active');assert.equal((await profile(first)).length,1);assert.ok((await home(first)).ok);
  if(env.ALNOOR_DEMO_TEST_ID){
    for(const mode of ['practice','exam']){
      const {attempt,permissions}=await learning(first,'start',{test:env.ALNOOR_DEMO_TEST_ID,mode,timed:mode==='exam',selection_v:1});
      await learning(first,'answer',{attempt:attempt.id,index:0,value:0});
      attempts.push({attempt,permissions,mode});
    }
  }
  if(env.ALNOOR_DEMO_MOCK_ID){
    const mock=await learning(first,'start',{test:env.ALNOOR_DEMO_MOCK_ID,mode:'exam',timed:true,selection_v:1});
    assert.equal(mock.questions.length,30);assert.ok(mock.attempt.deadline);
    await learning(first,'answer',{attempt:mock.attempt.id,index:0,value:0});
    await learning(first,'finish',{attempt:mock.attempt.id});
    attempts.push({attempt:mock.attempt,permissions:mock.permissions,mode:'exam',finished:true});
  }
  assert.equal((await operation('enable',{revision:(await list()).revision},first)).status,403);
  const second=await login();assert.equal(await claim(second,b),'device_limit');assert.equal(await status(first),'active');
  await change('enable');
  const mobile=await login();assert.equal(await claim(mobile,b),'active');
  assert.deepEqual(await profile(first),[]);assert.equal((await home(first)).status,403);
  for(const {attempt,permissions,mode,finished} of attempts){
    assert.equal((await call('/functions/v1/learning',first,{action:'answer',attempt:attempt.id,index:0,value:1})).status,403);
    const resumed=await learning(mobile,'resume',{attempt:attempt.id,selection_v:1});
    assert.equal(resumed.answers[0],0);assert.equal(resumed.mode,mode);assert.deepEqual(resumed.permissions,permissions);
    assert.equal(resumed.attempt.deadline,attempt.deadline);
    if(finished)assert.equal(resumed.result.total,30);
  }
  console.log('Synthetic learning attempts verified:',attempts.length,'(full course acceptance needs both fixture test IDs).');
  await rpc('student_session_logout',first);assert.equal(await status(mobile),'active');
  assert.equal(await claim(first,a),'login_required');
  const laptop=await login();assert.equal(await claim(laptop,a),'active');assert.deepEqual(await profile(mobile),[]);
  const third=await login();assert.equal(await claim(third,c),'device_limit');assert.equal(await status(laptop),'active');
  const keep=(await list()).devices.find(d=>!d.active);
  const one=await change('disable',keep.id);assert.equal(one.devices.length,1);assert.equal(one.devices[0].id,keep.id);
  assert.deepEqual(await profile(laptop),[]);
  const next=await login();assert.equal(await claim(next,b),'active');await change('logout');assert.deepEqual(await profile(next),[]);
  await change('remove',keep.id);assert.equal((await list()).devices.length,0);
  const [left,right]=await Promise.all([login(),login()]);
  const race=await Promise.all([claim(left,a),claim(right,c)]);
  assert.deepEqual(race.sort(),['active','device_limit']);assert.equal((await list()).devices.length,1);
  await change('enable');
  const [again,other]=await Promise.all([login(),login()]);
  await Promise.all([claim(again,a),claim(other,c)]);
  const states=await Promise.all([status(again),status(other)]);
  assert.equal(states.filter(s=>s==='active').length,1);
  const authorized=states[0]==='active'?again:other;
  const refreshed=await required('/auth/v1/token?grant_type=refresh_token',null,{refresh_token:authorized.refresh_token});
  assert.equal(await status(refreshed),'active');
  assert.ok((await home(teacher)).ok);
  assert.equal((await change('unlimited')).unlimited,true);
  const u1=await login();assert.equal(await claim(u1,a),'active');
  const u2=await login();assert.equal(await claim(u2,b),'active');
  const u3=await login();assert.equal(await claim(u3,c),'active');
  assert.equal((await list()).devices.length,3);assert.equal(await status(u3),'active');
  assert.deepEqual(await profile(u1),[]);assert.deepEqual(await profile(u2),[]);
  assert.equal((await call('/functions/v1/chat-admin',u3,{action:'student-device-bulk',operation:'unlimited',confirmation:'ALL STUDENTS'})).status,403);
  const limited=await change('enable');assert.equal(limited.unlimited,false);assert.equal(limited.devices.length,2);assert.equal(await status(u3),'active');
  const newBrowser=await makeBrowser(),newLogin=await login();assert.equal(await claim(newLogin,newBrowser),'device_limit');assert.equal(await status(u3),'active');
  const retained=limited.devices.find(d=>d.active);assert.ok(retained);
  const restricted=await change('disable',retained.id);assert.equal(restricted.devices.length,1);assert.equal(restricted.unlimited,false);assert.equal(await status(u3),'active');
  console.log('PASS unlimited browser registration, single active session, student bulk denial, and return to 2/1 devices.');
  console.log('PASS staging Auth, device limits, admin permissions, stale Learning/RLS reads, logout, device selection, removal and concurrent logins.');
}finally{
  await change('reset');await change('disable');
  assert.deepEqual((await list()).devices,[]);
}
