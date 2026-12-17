import test from 'node:test';
import assert from 'node:assert/strict';
import {begin,eligible,readReturn,slot} from './controle.mjs';
import {key,eu,resource,callback} from './prepare.mjs';
const saved=key+'.replacement.v2',record={candidate:'public-fixture',bits:'111100-',http:201,status:'ECART'};
function storage(){
 const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),m};
}
function pair(){
 const local=storage();local.setItem(saved,JSON.stringify(record));return [local,storage()];
}
const meta={issuer:eu,registration_endpoint:eu+'/connect/register',authorization_endpoint:eu+'/oauth2/authorize',
 token_endpoint:eu+'/oauth2/token',revocation_endpoint:eu+'/oauth2/revoke',code_challenge_methods_supported:['S256'],
 token_endpoint_auth_methods_supported:['none'],response_types_supported:['code'],grant_types_supported:['authorization_code'],scopes_supported:['mcp.tools']};
async function fake(url,o){
 assert.equal(o.credentials,'omit');assert.ok(url.startsWith(eu+'/.well-known/'));assert.ok(!o.method||o.method==='GET');
 return Response.json(url.endsWith('/mcp')?{resource,authorization_servers:[eu],scopes_supported:['mcp.tools']}:meta);
}
async function run(){
 const [local,session]=pair();
 const r=await begin(local,session,true,fake,5000);
 const url=new URL(r.url);return {local,session,url,state:url.searchParams.get('state')};
}
test('only observed receipt and explicit action',async()=>{
 const [l,s]=pair();
 assert.equal((await begin(l,s,false,fake)).status,'ANNULE');
 for(const patch of [{status:'INCOMPLET'},{candidate:'bad value'},{http:200},{bits:'111110-'}]){
  l.setItem(saved,JSON.stringify({...record,...patch}));assert.equal(eligible(l),null);
 }
 l.setItem(saved,JSON.stringify(record));l.setItem(key,'another');assert.equal(eligible(l),null);
});
test('authorization URL bound to EU, fixed return, no offline or openid',async()=>{
 const {url,session,state,local}=await run(),p=url.searchParams;
 assert.equal(url.origin+url.pathname,eu+'/oauth2/authorize');
 assert.equal(p.get('scope'),'mcp.tools');assert.equal(p.get('response_mode'),'fragment');
 assert.equal(p.get('redirect_uri'),callback);assert.equal(p.get('resource'),resource);
 assert.equal(p.get('response_type'),'code');assert.equal(p.get('code_challenge_method'),'S256');
 assert.equal(p.get('code_challenge').length,43);assert.equal(state.length,43);
 assert.ok(!p.has('code_verifier'));assert.equal(session.m.size,1);assert.equal(local.m.size,1);
 assert.deepEqual(Object.keys(JSON.parse(session.getItem(slot))),['digest','created']);
 assert.ok(!session.getItem(slot).includes(state));
});
test('refusal is single-use',async()=>{
 const {session,state}=await run();const f='#error=access_denied&state='+state;
 assert.equal(await readReturn(session,'',f,5100),'REFUS');
 assert.equal(await readReturn(session,'',f,5200),'SESSION');
});
test('reject stale, duplicate, foreign or mismatched state',async()=>{
 for(const [suffix,stamp,want] of [['',605001,'EXPIRE'],['&state=xx',5100,'ETAT'],['&iss=https://invalid.example/',5100,'ORIGINE'],['&error=other',5100,'FORMAT']]){
  const {session,state}=await run();
  assert.equal(await readReturn(session,'','#error=access_denied&state='+state+suffix,stamp),want);
 }
 const {session}=await run();assert.equal(await readReturn(session,'?error=access_denied&state=bad','',5100),'ETAT');
});
test('discard all unexpected approvals',async()=>{
 for(const k of ['code','access_token','refresh_token','id_token']){
  const {session,state}=await run();
  assert.equal(await readReturn(session,'','#error=access_denied&state='+state+'&'+k+'=dummy',5100),'RETOUR-IGNORE');
  assert.equal(session.m.size,0);
 }
});
test('untrusted text is never included in the diagnostic',async()=>{
 const {state,session}=await run();
 assert.equal(await readReturn(session,'?error=unexpected&error_description=private&state='+state,'',5100),'AUTRE');
});
test('scope rejection is distinguished from refusal',async()=>{
 const {state,session}=await run();assert.equal(await readReturn(session,'','#error=invalid_scope&state='+state,5100),'PERMISSION');
});
test('network failure is closed and does not store a session',async()=>{
 const [l,s]=pair();assert.equal((await begin(l,s,true,async()=>{throw Error('offline')})).status,'DOCUMENTS');
 assert.equal(s.m.size,0);assert.equal(l.getItem(saved),JSON.stringify(record));
});

test('retired R21E cannot start with default browser transport',async()=>{
 const [l,s]=pair();
 assert.deepEqual(await begin(l,s,true),{status:'TERMINE'});
 assert.equal(s.m.size,0);
});
test('retired page has no script, active control, network or form',async()=>{
 const {readFile}=await import('node:fs/promises');
 const page=await readFile(new URL('./controle.html',import.meta.url),'utf8');
 assert.doesNotMatch(page,/<(script|form|iframe|a|button|input|img|link)\b/i);
 assert.match(page,/connect-src 'none'/);assert.match(page,/script-src 'none'/);
});
