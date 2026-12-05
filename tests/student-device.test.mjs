import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';

const source=readFileSync(new URL('../supabase/functions/student-device/index.ts',import.meta.url),'utf8');
const shared=readFileSync(new URL('../supabase/functions/_shared/security.ts',import.meta.url),'utf8');
const bounded=readFileSync(new URL('../supabase/functions/_shared/link-preview.ts',import.meta.url),'utf8').split('\n').find(line=>line.startsWith('export async function boundedText')).replace('export ','');
const uuid=s=>typeof s==='string'&&/^[0-9a-f-]{36}$/i.test(s);
const student=crypto.randomUUID(),session=crypto.randomUUID();
const encode=b=>Buffer.from(b).toString('base64');
const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
const raw=await crypto.subtle.exportKey('raw',pair.publicKey);
async function proof(sid=session){
  const message=new TextEncoder().encode('AL-NOOR device v1/'+student+'/'+sid);
  return {key:encode(raw),signature:encode(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,message))};
}
function fixture({sessionId=session,role='student',result='active',error=false}={}){
  let handler;const claims=[];
  const reply=(body,status=200)=>Response.json(body,{status});
  const admin={rpc:async(name,args)=>{claims.push({name,args});return {data:result,error};}};
  vm.runInNewContext(stripTypeScriptTypes(bounded+'\n'+source.replace(/^import[^\n]*\n/gm,'')),{
    context:async()=>({admin,reply,user:{id:student},profile:{role}}),uuid,Deno:{serve:fn=>handler=fn},
    crypto,TextEncoder,TextDecoder,atob,Uint8Array
  });
  const payload=Buffer.from(JSON.stringify({sub:student,session_id:sessionId,amr:[{method:'password'}]})).toString('base64url');
  return {claims,send:body=>handler(new Request('https://fixture.invalid',{method:'POST',
    headers:{authorization:'Bearer demo.'+payload+'.demo','user-agent':'Mozilla/5.0 (Windows NT) Chrome/123'},
    body:JSON.stringify(body)}))};
}
test('Edge verifies browser signature and derives the database identity from the authenticated login',async()=>{
  const f=fixture();assert.equal((await f.send({...await proof(),p_student:'ignored',p_description:'ignored'})).status,200);
  const {name,args}=f.claims[0];assert.equal(name,'student_session_claim');assert.equal(args.p_student,student);
  assert.equal(args.p_session,session);assert.equal(args.p_description,'Chrome · Windows');
  assert.equal(args.p_fingerprint,Buffer.from(await crypto.subtle.digest('SHA-256',raw)).toString('hex'));
});
test('A signature bound to another login cannot authorize this session',async()=>{
  const f=fixture();assert.equal((await f.send(await proof(crypto.randomUUID()))).status,403);assert.equal(f.claims.length,0);
});
test('Missing session claim and invalid browser key cannot reach registration',async()=>{
  for(const [f,body] of [[fixture({sessionId:null}),await proof()],[fixture(),{key:'invalid',signature:'invalid'}]]){
    assert.equal((await f.send(body)).status,403);assert.equal(f.claims.length,0);
  }
});
test('Request size is bounded even without a content-length header',async()=>{
  const f=fixture();assert.equal((await f.send({key:'x'.repeat(2049)})).status,413);assert.equal(f.claims.length,0);
});
test('Admin bypasses student registration, and database failure denies authorization',async()=>{
  const admin=fixture({role:'admin'});assert.deepEqual(await (await admin.send({})).json(),{state:'off'});assert.equal(admin.claims.length,0);
  const f=fixture({error:true});assert.equal((await f.send(await proof())).status,503);
});
test('Normal Edge context asks for the profile under the verified user JWT, and stops before service actions on a stale session',async()=>{
  const authorization='Bearer fixture-session';let count=0;let context;
  const createClient=(_url,key,options)=>{
    if(key==='fixture-service')return {auth:{getUser:async token=>{assert.equal(token,'fixture-session');return {data:{user:{id:student}}};}}};
    assert.equal(options.global.headers.Authorization,authorization);count++;
    const query={select:()=>query,eq:()=>query,single:async()=>({data:null,error:{code:'PGRST116'}})};
    return {from:()=>query};
  };
  const code=shared.replace(/^import[^\n]*\n/,'').replace('export { createClient };','').replaceAll('export ','');
  vm.runInNewContext(stripTypeScriptTypes(code)+'\nprovide(context);',{
    createClient,provide:fn=>context=fn,Response,Deno:{env:{get:k=>k==='SUPABASE_SERVICE_ROLE_KEY'?'fixture-service':undefined}}
  });
  const result=await context(new Request('https://fixture.invalid',{method:'POST',headers:{authorization}}));
  assert.equal(result.early.status,403);assert.equal((await result.early.json()).code,'session_check');assert.equal(count,1);
});
