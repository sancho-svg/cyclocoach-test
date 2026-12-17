import test from 'node:test';
import assert from 'node:assert/strict';
import {origin,resource,capability,decision,docs,readPublic} from './discovery.mjs';
const a={issuer:origin,authorization_endpoint:origin+'/authorize',token_endpoint:origin+'/token',registration_endpoint:origin+'/register',
 token_endpoint_auth_methods_supported:['none'],response_types_supported:['code'],code_challenge_methods_supported:['S256']};
const r={resource,authorization_servers:[origin]};
function decide(extra={},rs=r){return decision([{path:docs[0],status:200,info:capability(docs[0],rs)},
 {path:docs[2],status:200,info:capability(docs[2],{...a,...extra})}])}
test('candidate only',()=>assert.deepEqual(decide(),{reasons:[],metadataCandidate:true,loginEnabled:false}));
test('public client required',()=>assert.equal(decide({token_endpoint_auth_methods_supported:['client_secret_basic']}).metadataCandidate,false));
test('no downgrade',()=>assert.deepEqual(decide({code_challenge_methods_supported:['plain']}).reasons,['check-pkce']));
test('wrong provider or resource',()=>{
 assert.ok(!decide({}, {...r,resource:'https://example.org/mcp'}).metadataCandidate);
 assert.ok(!decide({issuer:origin+'.example.org'}).metadataCandidate);
 assert.ok(!decide({token_endpoint:'https://example.org/token'}).metadataCandidate);
});
test('no network means no assumption',async()=>{
 const x=await readPublic(docs[0],async()=>{throw Error('do not export')});assert.equal(x.error,'unavailable');
 assert.equal(decision([x]).metadataCandidate,false);
});
test('untrusted URLs refused',async()=>await assert.rejects(readPublic('https://example.org',()=>assert.fail())));
test('only allowlisted results',async()=>{
 const v=await readPublic(docs[2],async(url,params)=>{
  assert.equal(url,origin+docs[2]);assert.equal(params.credentials,'omit');assert.equal(params.redirect,'error');
  return new Response(JSON.stringify({...a,privateText:'hidden'}));
 });
 assert.equal(v.info.pkce,true);assert.ok(!JSON.stringify(v).includes('hidden'));
});
test('invalid document and byte limit',async()=>{
 assert.equal((await readPublic(docs[0],async()=>new Response('a'.repeat(65537)))).error,'size');
 assert.equal((await readPublic(docs[0],async()=>new Response('<html>'))).error,'invalid');
});
import {corosRoute,declared} from './routing.mjs';
test('only fixed HTTPS COROS metadata paths without parameters',()=>{
 for(const bad of ['https://coros.com.example.com/','https://invalidcoros.com','https://example.com@coros.com','https://mcp.coros.com/?secret=1','https://mcp.coros.com/#secret','http://coros.com/','https://example.org/token'])
  assert.equal(corosRoute(bad),null);
 assert.deepEqual(declared({issuer:origin,private:'a'}),{issuer:origin+'/'});
});
