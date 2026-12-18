import test from 'node:test';
import assert from 'node:assert/strict';
import {eu,key,resource,callback} from './prepare.mjs';
import {startTemporary,finishTemporary,slot,localSlot} from './temporaire.mjs';
import {createHash} from 'node:crypto';
function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),m}}
const meta={issuer:eu,registration_endpoint:eu+'/connect/register',authorization_endpoint:eu+'/oauth2/authorize',
 token_endpoint:eu+'/oauth2/token',revocation_endpoint:eu+'/oauth2/revoke',code_challenge_methods_supported:['S256'],
 token_endpoint_auth_methods_supported:['none'],response_types_supported:['code'],grant_types_supported:['authorization_code'],
 scopes_supported:['mcp.tools','openid'],revocation_endpoint_auth_methods_supported:['none']};
const saved=key+'.replacement.v2',record={candidate:'public-fixture',bits:'111100-',http:201,status:'ECART'};
const fixture={access_token:'test-value',token_type:'Bearer',scope:'mcp.tools'};
async function flow({v2=false,token=fixture,fail=false,serverError=false,revokeStatus=200,loop=false,sse=false,allow=true,revocation=true,grantError=false,unknown=false}={}){
 const l=storage(),s=storage();l.setItem(saved,JSON.stringify(record));const calls=[],retired=[];
 let auth;
 const mock=async(u,o)=>{
  assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');assert.equal(o.cache,'no-store');
  if(u===eu+'/.well-known/oauth-protected-resource/mcp')return Response.json({resource,authorization_servers:[eu],scopes_supported:['mcp.tools']});
  if(u===eu+'/.well-known/oauth-authorization-server')return Response.json({...meta,revocation_endpoint_auth_methods_supported:revocation?['none']:[]});
  if(u===eu+'/oauth2/token'){
   calls.push('exchange');assert.equal(s.getItem(slot),null);assert.equal(s.getItem(localSlot),null);
   assert.equal(o.body.get('code'),'fake-code');assert.equal(o.body.get('client_id'),record.candidate);
   assert.equal(o.body.get('redirect_uri'),callback);assert.equal(o.body.get('resource'),resource);
   assert.equal(createHash('sha256').update(o.body.get('code_verifier')).digest('base64url'),auth.get('code_challenge'));
   if(grantError)return new Response('private-error',{status:400});
   if(unknown)throw Error('response lost');
   return Response.json(token);
  }
  if(u===eu+'/oauth2/revoke'){
   retired.push(o.body.get('token_type_hint'));
   return new Response('',{status:revokeStatus});
  }
  assert.equal(u,resource);assert.equal(o.headers.Authorization,'Bearer test-value');
  const {id,method,params}=JSON.parse(o.body);calls.push(method);
  if(fail)throw Error('never show this');
  if(method==='notifications/initialized')return new Response(null,{status:202});
  if(method==='initialize')return Response.json({jsonrpc:'2.0',id,result:{protocolVersion:'2025-06-18'}});
  assert.equal(method,'tools/list');
  if(serverError)return Response.json({jsonrpc:'2.0',id,error:{message:'confidential'}});
  const result=!params.cursor||loop?{tools:[{name:'queryActivitySummary'},{name:'createTrainingPlan'}],nextCursor:'page2'}:
   {tools:[{name:'querySportRecords'},{name:'downloadActivityFitFiles'},{name:'queryEvoLab'}]};
  const reply={jsonrpc:'2.0',id,result};
  return sse?new Response(':ping\r\n\r\nevent: message\r\ndata: '+JSON.stringify(reply)+'\r\n\r\n',{headers:{'Content-Type':'text/event-stream'}}):Response.json(reply);
 };
 const start=await startTemporary(l,s,allow,mock,1000,v2);
 if(!start.url)return {start,calls,s};
 auth=new URL(start.url).searchParams;
 const finish=(str,query='',time=1500,mode=v2?'local':null)=>finishTemporary(l,s,query,str??'#state='+auth.get('state')+'&code=fake-code',mock,time,mode);
 return {start,auth,finish,calls,retired,l,s,state:auth.get('state')};
}
test('consent required and public revocation advertised',async()=>{
 assert.equal((await flow({allow:false})).start.status,'ANNULE');
 assert.equal((await flow({revocation:false})).start.status,'PARAMETRES');
});
test('minimal request bound to EU and PKCE',async()=>{
 const {auth,start,s}=await flow();
 assert.equal(new URL(start.url).origin,eu);
 for(const [k,v] of Object.entries({resource,scope:'mcp.tools',response_mode:'fragment',response_type:'code',redirect_uri:callback,code_challenge_method:'S256'}))assert.equal(auth.get(k),v);
 assert.equal(auth.has('code_verifier'),false);assert.equal(s.m.size,1);
});
for(const sse of [true,false])test('only list methods; pagination, disposal and revocation '+sse,async()=>{
 const f=await flow({sse});assert.deepEqual(await f.finish(),{status:'CATALOGUE-1111',cleanup:'REVOCATION-200'});
 assert.deepEqual(f.calls,['exchange','initialize','notifications/initialized','tools/list','tools/list']);
 assert.deepEqual(f.retired,['access_token']);assert.equal(f.s.m.size,0);assert.equal(f.l.m.size,1);
 assert.equal((await f.finish()).status,'SESSION');
});
test('refusal without exchange',async()=>{
 const f=await flow();assert.equal((await f.finish('#error=access_denied&state='+f.state)).status,'REFUS');assert.deepEqual(f.calls,[]);
});
test('ambiguous, unknown, stale and query callbacks refused',async()=>{
 for(const bad of ['&state=x','&code=duplicate','&error=access_denied','&iss=https://example.com','&scope=openid','&access_token=dummy']){
  const f=await flow();const r=await f.finish('#state='+f.state+'&code=fake-code'+bad);
  assert.equal(r.cleanup,'SANS-ECHANGE');assert.deepEqual(f.calls,[]);
 }
 const g=await flow();assert.equal((await g.finish('','?state='+g.state+'&code=fake-code')).status,'FORMAT-RETOUR');
 const h=await flow();assert.equal((await h.finish(null,'',601001)).status,'EXPIRE');
 const j=await flow();assert.equal((await j.finish('#state='+'x'.repeat(43)+'&code=fake-code')).status,'ETAT');
});
test('no change of client across redirects',async()=>{
 const f=await flow();f.l.setItem(saved,JSON.stringify({...record,candidate:'changed'}));assert.equal((await f.finish()).status,'CONTEXTE');assert.deepEqual(f.calls,[]);
});
test('unexpected scope or refresh prevents list and triggers disposal',async()=>{
 for(const extra of [{scope:'openid mcp.tools'},{refresh_token:'never-refresh'},{id_token:'unexpected'}]){
  const f=await flow({token:{...fixture,...extra}});
  assert.equal((await f.finish()).status,'PORTEE');assert.deepEqual(f.calls,['exchange']);
  assert.deepEqual(f.retired,extra.refresh_token?['access_token','refresh_token']:['access_token']);
 }
});
test('no suppression of revocation failure',async()=>{
 const f=await flow({revokeStatus:400});assert.equal((await f.finish()).cleanup,'NON-CONFIRME');
});
test('revoke on errors and pagination loop',async()=>{
 for(const o of [{fail:true},{loop:true},{serverError:true}]){
  const f=await flow(o);const result=await f.finish();
  assert.ok(['PAGES','LECTURE-ECHEC'].includes(result.status));assert.equal(result.cleanup,'REVOCATION-200');
  assert.deepEqual(f.retired,['access_token']);assert.doesNotMatch(JSON.stringify(result),/confidential|never show|test-value/);
 }
});
test('uncertain or refused exchange no retries',async()=>{
 for(const o of [{unknown:true},{grantError:true}]){
  const f=await flow(o);assert.equal((await f.finish()).status,o.unknown?'ECHANGE-INCERTAIN':'ECHANGE-400');
  assert.equal((await f.finish()).status,'SESSION');assert.deepEqual(f.calls,['exchange']);
 }
});
test('F2 standard code response in locally handled query, one exchange only',async()=>{
 const f=await flow({v2:true});assert.equal(f.auth.has('response_mode'),false);
 const query='?state='+f.state+'&code=fake-code';
 assert.equal((await f.finish('',query)).status,'CATALOGUE-1111');
 assert.equal((await f.finish('',query)).status,'SESSION');
 assert.deepEqual(f.retired,['access_token']);
});
test('F2 fragment still supported',async()=>{
 const f=await flow({v2:true});assert.equal((await f.finish()).status,'CATALOGUE-1111');
});
test('F2 no query exchange on an uncontrolled callback',async()=>{
 const f=await flow({v2:true});
 assert.equal((await f.finish('','?state='+f.state+'&code=fake-code',1500,'direct')).status,'PROTECTION');
 assert.equal(f.calls.length,0);
});
test('F2 refusal with empty code',async()=>{
 const f=await flow({v2:true});assert.equal((await f.finish('','?state='+f.state+'&code=&error=access_denied')).status,'REFUS');
 assert.equal(f.calls.length,0);
});
test('F2 no mixing, overflow or empty input',async()=>{
 for(const [fragment,query,why] of [['','','VIDE'],['#state=x','?code=x','DEUX-FORMATS'],['','?'+'x'.repeat(8192),'TROP-LONG']]){
  const f=await flow({v2:true});
  assert.equal((await f.finish(fragment,query)).status,why);assert.equal(f.calls.length,0);
 }
});
test('F2 state, duplicate, error, issuer, expiry and scope controls remain active',async()=>{
 for(const suffix of ['&state=x','&code=duplicate','&error=access_denied','&iss=https://invalid.example/','&scope=openid','&access_token=dummy','&error_description=private']){
  const f=await flow({v2:true});assert.equal((await f.finish('','?code=fake-code&state='+f.state+suffix)).cleanup,'SANS-ECHANGE');
  assert.equal(f.calls.length,0);
 }
 const f=await flow({v2:true});assert.equal((await f.finish('','?code=fake-code&state='+f.state,601001)).status,'EXPIRE');
 assert.equal(f.calls.length,0);
});
test('R21G rejects ordinary catalogue consent and future dates before a request',async()=>{
 const l=storage(),s=storage();l.setItem(saved,JSON.stringify(record));
 for(const [permission,day] of [[true,'2025-01-01'],['READ-ONE-FIT','2099-12-30']]){
  let count=0;
  const r=await startTemporary(l,s,permission,()=>{count++},Date.now(),true,day);
  assert.equal(r.status,'ACCORD');assert.equal(count,0);
 }
});
test('R21G changed day fails before exchange',async()=>{
 const l=storage(),s=storage();l.setItem(saved,JSON.stringify(record));
 const {rideSlot}=await import('./temporaire.mjs');
 const start=await startTemporary(l,s,'READ-ONE-FIT',async u=>Response.json(u.endsWith('/mcp')?{resource,authorization_servers:[eu],scopes_supported:['mcp.tools']}:meta),Date.now(),true,'2025-01-01');
 const state=new URL(start.url).searchParams.get('state');
 const recordSaved=JSON.parse(s.getItem(rideSlot));recordSaved.day='2025-01-02';s.setItem(rideSlot,JSON.stringify(recordSaved));
 let calls=0;
 const r=await finishTemporary(l,s,'?state='+state+'&code=mock','',()=>calls++,Date.now(),'local',true);
 assert.equal(r.status,'ETAT');assert.equal(calls,0);
});
test('R21H permission, reference and sport bound to explicit attempt',async()=>{
 const l=storage(),s=storage();l.setItem(saved,JSON.stringify(record));
 const {rideSlot}=await import('./temporaire.mjs');
 const go=(scope,ref)=>startTemporary(l,s,scope,async u=>Response.json(u.endsWith('/mcp')?{resource,authorization_servers:[eu],scopes_supported:['mcp.tools']}:meta),Date.now(),true,'2025-01-01',ref);
 assert.equal((await go('READ-ONE-FIT','none')).status,'ACCORD');
 assert.equal((await go('READ-INDOOR-TEST',null)).status,'ACCORD');
 assert.equal((await go('READ-INDOOR-TEST','bad')).status,'ACCORD');
 for(const edit of [v=>delete v.reference,v=>v.reference='none']){
  const ref='c'.repeat(64),start=await go('READ-INDOOR-TEST',ref);
  assert.ok(!start.url.includes(ref));
  const savedState=JSON.parse(s.getItem(rideSlot));edit(savedState);s.setItem(rideSlot,JSON.stringify(savedState));
  const state=new URL(start.url).searchParams.get('state');let requests=0;
  const result=await finishTemporary(l,s,'?state='+state+'&code=mock','',()=>requests++,Date.now(),'local',true);
  assert.equal(result.status,'ETAT');assert.equal(requests,0);
 }
});
test('R21K list only: user action, callback protection, day range and tamper checks',async()=>{
 const l=storage(),s=storage();l.setItem(saved,JSON.stringify(record));
 const {week}=await import('./semaine.mjs');
 const now=Date.now(),span=week(now);
 const go=(scope,range,controlled=true)=>startTemporary(l,s,scope,async u=>Response.json(u.endsWith('/mcp')?{resource,authorization_servers:[eu],scopes_supported:['mcp.tools']}:meta),now,controlled,null,null,range);
 assert.equal((await go(true,span)).status,'ACCORD');
 assert.equal((await go('READ-WEEK-ONLY',span,false)).status,'ACCORD');
 assert.equal((await go('READ-WEEK-ONLY',{...span,first:'2012-01-01'})).status,'PERIODE');
 for(const edit of [v=>delete v.range,v=>v.range.first='1999-01-01']){
  const start=await go('READ-WEEK-ONLY',span);
  const c=JSON.parse(s.getItem(localSlot));edit(c);s.setItem(localSlot,JSON.stringify(c));
  let n=0;const state=new URL(start.url).searchParams.get('state');
  const r=await finishTemporary(l,s,'?state='+state+'&code=mock','',()=>n++,now,'local');
  assert.equal(r.cleanup,'SANS-ECHANGE');assert.equal(n,0);
 }
});
test('R21L an existing list-only permission cannot become a FIT request by editing browser state',async()=>{
 const l=storage(),s=storage();l.setItem(saved,JSON.stringify(record));
 const {week}=await import('./semaine.mjs');
 const now=Date.now(),span=week(now);
 for(const allow of ['READ-WEEK-ONLY','READ-LATEST-UNMATCHED']){
  const start=await startTemporary(l,s,allow,async u=>Response.json(u.endsWith('/mcp')?{resource,authorization_servers:[eu],scopes_supported:['mcp.tools']}:meta),now,true,null,null,span);
  const c=JSON.parse(s.getItem(localSlot));if(c.missing)delete c.missing;else c.missing=true;
  s.setItem(localSlot,JSON.stringify(c));let requests=0;
  const r=await finishTemporary(l,s,'?state='+new URL(start.url).searchParams.get('state')+'&code=mock','',()=>requests++,now,'local');
  assert.equal(requests,0);assert.equal(r.status,'ETAT');
 }
});
