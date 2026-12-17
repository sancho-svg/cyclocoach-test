// Serve the callback for real on loopback. COROS requests are all intercepted.
// No account, external authorization, original data or diagnostic uploads.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {eu,home,resource,key} from './prepare.mjs';
const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
const files=['relance.html','relance-ui.mjs','protection.mjs','retour-local.js','temporaire.mjs','prepare.mjs','controle.mjs','catalogue.mjs','retour.html','retour.mjs'];
const root='/cyclocoach-test/coros-sync/',seen=[];
let base,browser;
const server=createServer(async(req,res)=>{
 const f=req.url.split('?')[0].slice(root.length);
 if(!req.url.startsWith(root)||!files.includes(f)){res.writeHead(404);res.end();return}
 seen.push([req.url,req.headers.referer??'']);
 const source=(await readFile(new URL('./'+f,import.meta.url),'utf8')).replaceAll(home,base);
 res.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html':'text/javascript','Cache-Control':'no-store'});
 res.end(source);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
base='http://127.0.0.1:'+server.address().port+root;
try{
 browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({viewport:{width:320,height:680},permissions:['clipboard-read','clipboard-write']});
 let which='query';const calls=[],faults=[];
 const page=await ctx.newPage();page.setDefaultTimeout(7500);
 page.on('pageerror',()=>faults.push('script'));
 await ctx.route('https://mcpeu.coros.com/**',async route=>{
  const req=route.request(),u=req.url();
  const headers={'access-control-allow-origin':new URL(base).origin,'access-control-allow-methods':'GET, POST','access-control-allow-headers':'Content-Type, Authorization, MCP-Protocol-Version'};
  const json=(obj,status=200)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(obj)});
  if(req.method()==='OPTIONS')return json({});
  if(u===eu+'/.well-known/oauth-protected-resource/mcp'){calls.push('resource');return json({resource,authorization_servers:[eu],scopes_supported:['mcp.tools']})}
  if(u===eu+'/.well-known/oauth-authorization-server'){
   calls.push('issuer');return json({issuer:eu,registration_endpoint:eu+'/connect/register',
   authorization_endpoint:eu+'/oauth2/authorize',token_endpoint:eu+'/oauth2/token',revocation_endpoint:eu+'/oauth2/revoke',
   code_challenge_methods_supported:['S256'],token_endpoint_auth_methods_supported:['none'],revocation_endpoint_auth_methods_supported:['none'],
   response_types_supported:['code'],grant_types_supported:['authorization_code'],scopes_supported:['mcp.tools']});
  }
  if(u.startsWith(eu+'/oauth2/authorize?')){
   calls.push('authorize');
   const p=new URL(u).searchParams;
   if(p.has('response_mode')||p.get('scope')!=='mcp.tools'||p.get('redirect_uri')!==base+'retour.html')faults.push('request');
   const target=base+'retour.html'+(which==='fragment'?'#':'?')+'state='+encodeURIComponent(p.get('state'))+
    (which==='refuse'?'&error=access_denied&code=':'&code=sample-fixture')+(which==='mixed'?'#state=other':'');
   return route.fulfill({status:200,contentType:'text/html',body:'<html><body><a id="response" href="'+target+'">Simulation</a></body></html>'});
  }
  if(u===eu+'/oauth2/token'){
   calls.push('exchange');const fields=new URLSearchParams(req.postData());
   if(fields.get('code')!=='sample-fixture'||fields.get('code_verifier')?.length!==43)faults.push('exchange');
   return json({token_type:'Bearer',scope:'mcp.tools',access_token:'fixture-only'});
  }
  if(u===resource){
   const {id,method}=req.postDataJSON();calls.push(method);
   if(method==='initialize')return json({jsonrpc:'2.0',id,result:{protocolVersion:'2025-06-18'}});
   if(method==='notifications/initialized')return route.fulfill({status:202,headers,body:''});
   if(method==='tools/list')return json({jsonrpc:'2.0',id,result:{tools:['querySportRecords','queryActivitySummary','queryEvoLab','downloadActivityFitFiles'].map(name=>({name}))}});
  }
  if(u===eu+'/oauth2/revoke'){calls.push('revoke');return json({})}
  faults.push('unexpected');return route.abort();
 });
 await page.goto(base+'relance.html');
 await page.evaluate(k=>localStorage.setItem(k,JSON.stringify({candidate:'public-fixture',bits:'111100-',http:201,status:'ECART'})),key+'.replacement.v2');
 for(const [name,expected] of [['query','CATALOGUE-1111 · REVOCATION-200 · Q'],['fragment','CATALOGUE-1111 · REVOCATION-200 · F'],['refuse','REFUS · SANS-ECHANGE · Q'],['mixed','DEUX-FORMATS · SANS-ECHANGE · MIXTE']]){
  which=name;calls.length=0;seen.length=0;
  await page.goto(base+'relance.html');assert.equal(calls.length,0);
  await page.getByRole('button',{name:'Autoriser le test temporaire'}).click();
  await page.locator('#response').click();await page.locator('#code:not(:empty)').waitFor();
  assert.equal(await page.locator('#code').textContent(),'R21F2 · EU · '+expected);
  assert.equal(page.url(),base+'retour.html');
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.local),'r21f2');
  assert.equal(await page.evaluate(()=>sessionStorage.length),0);
  assert.equal(seen.filter(([url])=>url===root+'retour.html').length,1);
  assert.ok(!JSON.stringify(seen).match(/sample-fixture|state=|code=|error=|fixture-only/));
  const allow=['resource','issuer','authorize'];
  if(['query','fragment'].includes(name))allow.push('exchange','initialize','notifications/initialized','tools/list','revoke');
  assert.deepEqual(calls,allow);assert.deepEqual(faults,[]);
  await page.getByRole('button',{name:'Copier le résultat'}).click();
  await page.getByText('Résultat copié').waitFor();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'R21F2 · EU · '+expected);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('RESULT-UI R21F2 '+name+' OK, clean callback request');
 }
}finally{await browser?.close();server.close()}
