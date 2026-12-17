import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectPublic} from './regional.mjs';
import {origin,docs} from './discovery.mjs';
const simulate=async (base,override={})=>{
 let calls=0;
 const r=await inspectPublic(()=>{},async(u,o)=>{
  assert.equal(u,origin+docs[calls++]);assert.equal(o.credentials,'omit');assert.equal(o.method,'GET');
  return new Response(JSON.stringify(u.endsWith('authorization-server')?{
   issuer:base,authorization_endpoint:base+'/oauth2/authorize',token_endpoint:base+'/oauth2/token',registration_endpoint:base+'/connect/register',
   response_types_supported:['code'],code_challenge_methods_supported:['S256'],token_endpoint_auth_methods_supported:['none'],...override
  }:{resource:base+'/mcp',authorization_servers:[base]}));
 });
 assert.equal(calls,3);return r;
};
test('consistent metadata, no login',async()=>{
 const r=await simulate('https://mcpeu.coros.com');
 assert.equal(r.code,'R21C · EU · 200.200.200 · 1111111');assert.equal(r.loginEnabled,false);
});
test('unverified address is not displayed',async()=>{
 const x=await simulate('https://invalid.example.com');
 assert.equal(x.aligned,false);assert.equal(x.gateway,'?');assert.ok(!x.code.includes('invalid'));
});
test('no silent region change',async()=>{
 const x=await simulate(origin,{token_endpoint:'https://mcpus.coros.com/oauth2/token'});
 assert.equal(x.aligned,false);assert.equal(x.code.slice(-7),'1111101');
});
test('no access and no credentials',async()=>{
 const x=await inspectPublic(()=>{},async()=>{throw Error('offline')});
 assert.equal(x.code,'R21C · ? · X.X.X · 0000000');assert.equal(x.loginEnabled,false);
});
