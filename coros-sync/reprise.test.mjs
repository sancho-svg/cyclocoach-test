import test from 'node:test';
import assert from 'node:assert/strict';
import {eu,key,pending,application} from './prepare.mjs';
import {assess,local,replaceOnce,marker} from './reprise.mjs';
const m={issuer:eu,registration_endpoint:eu+'/connect/register',authorization_endpoint:eu+'/oauth2/authorize',
 token_endpoint:eu+'/oauth2/token',revocation_endpoint:eu+'/oauth2/revoke',code_challenge_methods_supported:['S256'],
 token_endpoint_auth_methods_supported:['none'],response_types_supported:['code'],grant_types_supported:['authorization_code'],scopes_supported:['mcp.tools']};
const rs={resource:eu+'/mcp',authorization_servers:[eu],scopes_supported:['mcp.tools']};
const full={...application,client_id:'id-fixture'};
function storage(){const map=new Map([[pending,String(1700000000000)]]);return {map,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}}
const fail=()=>assert.fail('unexpected network or retry');
function server(last){
 let count=0;
 return async(u,o)=>{
  assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');
  switch(++count){
   case 1:return Response.json(rs);
   case 2:return Response.json(m);
   case 3:assert.equal(u,eu+'/connect/register');assert.equal(o.method,'POST');assert.deepEqual(JSON.parse(o.body),application);return last();
   default:fail()
  }
 };
}
test('no prior marker, no registration',async()=>{
 const s=storage();s.map.clear();assert.match(await replaceOnce(s,true,fail),/CONTEXTE$/);
});
test('existing public ID preserved',async()=>{
 const s=storage();s.setItem(key,'known');assert.match(await replaceOnce(s,true,fail),/DEJA-PRET$/);
});
test('no automatic retry without explicit action',async()=>assert.match(await replaceOnce(storage(),false,fail),/SANS-ACCORD$/));
test('minimal reply retained separately; no confirmation assumed',async()=>{
 const s=storage();const line=await replaceOnce(s,true,server(()=>Response.json({client_id:'public-fixture'},{status:201})));
 assert.equal(line,'R21D2 · EU · INCOMPLET · 201 · 11-----');
 assert.equal(s.getItem(key),null);assert.equal(JSON.parse(s.getItem(marker)).candidate,'public-fixture');
 assert.equal(await replaceOnce(s,true,fail),line);
});
test('full registration and replay after reload',async()=>{
 const s=storage(),line=await replaceOnce(s,true,server(()=>Response.json({...full,registration_access_token:'never-export'})));
 assert.equal(line,'R21D2 · EU · PRET · 200 · 1111111');assert.equal(s.getItem(key),full.client_id);
 assert.equal(JSON.stringify([...s.map]).includes('never-export'),false);assert.equal(local(s).report,line);
});
test('wrong callback, extra permissions and unexpected methods never approved',()=>{
 for(const delta of [{redirect_uris:['https://example.org']},{scope:'mcp.tools offline_access'},{token_endpoint_auth_method:'client_secret_basic'},{response_types:['token']},{grant_types:['authorization_code','refresh_token']}]){
  assert.equal(assess({...full,...delta}).status,'ECART');
 }
});
test('no secret retained, no echoed JSON or failure text',async()=>{
 for(const obj of [{...full,client_secret:'discard'},{access_token:'discard',client_id:'id-fixture'},{error:'discard'},null,[]]){
  const s=storage(),line=await replaceOnce(s,true,server(()=>Response.json(obj)));
  assert.doesNotMatch(line,/discard|id-fixture/);
  assert.doesNotMatch(s.getItem(marker),/discard|id-fixture/);
  assert.equal(s.getItem(key),null);
 }
});
test('malformed, offline, refusal: no new POST',async()=>{
 for(const last of [()=>new Response('private'),()=>{throw Error('private')},()=>new Response('private',{status:400})]){
  const s=storage(),line=await replaceOnce(s,true,server(last));
  assert.doesNotMatch(line,/private/);assert.equal(await replaceOnce(s,true,fail),line);
 }
});
test('corrupt local state not copied',()=>{
 const s=storage();s.setItem(marker,JSON.stringify({status:'unknown',bits:'private-id'}));assert.equal(local(s).report,'R21D2 · EU · STOCKAGE');
});
test('storage blocked before registration',async()=>{
 const s=storage();s.setItem=()=>{throw Error('quota')};assert.match(await replaceOnce(s,true,server(fail)),/STOCKAGE$/);
});
