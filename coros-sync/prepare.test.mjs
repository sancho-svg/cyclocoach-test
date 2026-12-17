import test from 'node:test';
import assert from 'node:assert/strict';
import {prepare,eu,resource,application,callback,identify,key,pending,accepts} from './prepare.mjs';
export const meta={issuer:eu,registration_endpoint:eu+'/connect/register',authorization_endpoint:eu+'/oauth2/authorize',
 token_endpoint:eu+'/oauth2/token',revocation_endpoint:eu+'/oauth2/revoke',code_challenge_methods_supported:['S256'],
 token_endpoint_auth_methods_supported:['none'],response_types_supported:['code'],grant_types_supported:['authorization_code'],scopes_supported:['mcp.tools','offline_access']};
export const rs={resource,authorization_servers:[eu],scopes_supported:['mcp.tools']};
const registration={...application,client_id:'public-fixture'};
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),m}};
function fake(last,as=meta){
 const calls=[];
 const request=async(u,p)=>{
  calls.push([u,p]);if(calls.length===1)return Response.json(rs);if(calls.length===2)return Response.json(as);
  return last();
 };
 return {calls,request};
}
test('region and PKCE verified before registration',async()=>{
 for(const delta of [{issuer:'https://mcpus.coros.com'},{token_endpoint_auth_methods_supported:['client_secret_post']},{code_challenge_methods_supported:['plain']},
  {token_endpoint:eu+'/unexpected'},{registration_endpoint:'https://example.org/'},{scopes_supported:['offline_access']}]){
  const f=fake(()=>assert.fail(),{...meta,...delta});
  assert.equal(await prepare(storage(),f.request),'PARAMETRES');assert.equal(f.calls.length,2);
 }
 assert.equal(accepts(meta,{...rs,resource:eu}),false);
});
test('public client only; no extra rights, code or secrets',async()=>{
 const s=storage(),f=fake(()=>Response.json({...registration,registration_access_token:'never-store'},{status:201}));
 assert.equal(await prepare(s,f.request),'PRET');assert.equal(s.m.size,1);assert.equal(s.getItem(key),'public-fixture');
 assert.equal(f.calls[2][0],eu+'/connect/register');assert.equal(f.calls[2][1].method,'POST');
 assert.equal(JSON.parse(f.calls[2][1].body).scope,'mcp.tools');
 assert.ok(f.calls.every(([,p])=>p.credentials==='omit'&&p.redirect==='error'&&p.referrerPolicy==='no-referrer'));
 const next=fake(()=>assert.fail());assert.equal(await prepare(s,next.request),'DEJA-PRET');assert.equal(next.calls.length,2);
});
test('no change of callback or scope',()=>{
 for(const delta of [{client_secret:'x'},{client_id:''},{redirect_uris:[callback,'https://example.org']},{scope:'mcp.tools offline_access'},{token_endpoint_auth_method:'client_secret_basic'},{grant_types:['refresh_token']}]){
  assert.equal(identify({...registration,...delta}),null);
 }
});
test('uncertain response is never retried automatically',async()=>{
 for(const act of [()=>{throw Error('offline')},()=>Response.json({}, {status:500}),()=>new Response('not json')]){
  const s=storage(),f=fake(act);assert.equal(await prepare(s,f.request),'A-VERIFIER');assert.ok(s.getItem(pending));
  const two=fake(()=>assert.fail());assert.equal(await prepare(s,two.request),'A-VERIFIER');assert.equal(two.calls.length,2);
 }
});
test('rejection does not expose response text',async()=>{
 const s=storage();assert.equal(await prepare(s,fake(()=>new Response('private',{status:400})).request),'REFUS-400');assert.equal(s.m.size,0);
});
test('no request to register without local storage',async()=>{
 const f=fake(()=>assert.fail());assert.equal(await prepare(null,f.request),'STOCKAGE');assert.equal(f.calls.length,2);
});
