import {context,uuid} from '../_shared/security.ts';
import {boundedText} from '../_shared/link-preview.ts';

const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const hex=(buffer:ArrayBuffer)=>Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');

Deno.serve(async req=>{
  const c=await context(req,2048,true);
  if(c.early)return c.early;
  const {admin,user,profile,reply}=c;
  if(profile.role!=='student')return reply({state:'off'});
  try{
    let raw;
    try{raw=await boundedText(req.body,2048);}catch{return reply({error:'Request too large'},413);}
    const proof=JSON.parse(raw);
    // getUser already authenticated this exact bearer. Never accept a session
    // ID, subject, or browser digest from the request body.
    const jwt=req.headers.get('authorization')!.split(' ')[1].split('.')[1];
    const claims=JSON.parse(new TextDecoder().decode(bytes(jwt.replace(/-/g,'+').replace(/_/g,'/'))));
    if(!uuid(claims.session_id)||claims.sub!==user.id||!claims.amr?.some((a:{method:string})=>a.method==='password'))
      return reply({state:'login_required'},403);
    if(typeof proof.key!=='string'||proof.key.length!==88||typeof proof.signature!=='string'||proof.signature.length!==88)
      return reply({error:'Invalid browser proof'},403);
    const rawKey=bytes(proof.key);
    if(rawKey.length!==65||rawKey[0]!==4)return reply({error:'Invalid browser key'},403);
    const key=await crypto.subtle.importKey('raw',rawKey,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
    const payload=new TextEncoder().encode('AL-NOOR device v1/'+user.id+'/'+claims.session_id);
    if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,bytes(proof.signature),payload))
      return reply({error:'Browser verification failed'},403);
    const digest=hex(await crypto.subtle.digest('SHA-256',rawKey));
    const ua=req.headers.get('user-agent')||'';
    const browser=/Edg\//.test(ua)?'Edge':/Firefox|FxiOS/.test(ua)?'Firefox':/Chrome|CriOS/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'Browser';
    const os=/Android/.test(ua)?'Android':/iPhone|iPad/.test(ua)?'iOS':/Windows/.test(ua)?'Windows':/Mac/.test(ua)?'macOS':/Linux/.test(ua)?'Linux':'unknown platform';
    const {data:state,error}=await admin.rpc('student_session_claim',{
      p_student:user.id,p_session:claims.session_id,p_fingerprint:digest,p_description:browser+' · '+os
    });
    if(error)return reply({error:'Device registration unavailable'},503);
    return reply({state});
  }catch{return reply({error:'Invalid browser verification request'},400);}
});
