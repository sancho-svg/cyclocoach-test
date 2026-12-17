import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {eu,home,resource,callback,key} from './prepare.mjs';
const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:320,height:650},permissions:['clipboard-read','clipboard-write']});
 const page=await ctx.newPage(),error=[];page.setDefaultTimeout(7500);
 page.on('pageerror',()=>error.push('page'));
 const calls=[],headers={'access-control-allow-origin':'https://sancho-svg.github.io','access-control-allow-methods':'GET, POST','access-control-allow-headers':'Content-Type, Authorization, MCP-Protocol-Version'};
 const files=['temporaire.html','temporaire-ui.mjs','temporaire.mjs','prepare.mjs','controle.mjs','catalogue.mjs','retour.html','retour.mjs'];
 let scenario='success';
 // No passthrough. Every provider request, including authorization, is synthetic.
 await ctx.route('**/*',async r=>{
  const req=r.request(),url=req.url(),f=url.split('?')[0].split('#')[0].slice(home.length);
  if(url.startsWith(home)&&files.includes(f))return r.fulfill({contentType:f.endsWith('html')?'text/html':'text/javascript',body:await readFile(new URL('./'+f,import.meta.url))});
  const reply=(obj,status=200)=>r.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(obj)});
  if(!url.startsWith(eu+'/')){error.push('foreign');return r.abort()}
  if(req.method()==='OPTIONS')return reply({});
  if(url===eu+'/.well-known/oauth-protected-resource/mcp'){calls.push('resource');return reply({resource,authorization_servers:[eu],scopes_supported:['mcp.tools']})}
  if(url===eu+'/.well-known/oauth-authorization-server'){
   calls.push('issuer');return reply({issuer:eu,registration_endpoint:eu+'/connect/register',
    authorization_endpoint:eu+'/oauth2/authorize',token_endpoint:eu+'/oauth2/token',revocation_endpoint:eu+'/oauth2/revoke',
    code_challenge_methods_supported:['S256'],token_endpoint_auth_methods_supported:['none'],revocation_endpoint_auth_methods_supported:['none'],
    response_types_supported:['code'],grant_types_supported:['authorization_code'],scopes_supported:['mcp.tools']});
  }
  if(url.startsWith(eu+'/oauth2/authorize?')){
   calls.push('authorize');
   const p=new URL(url).searchParams;
   if(p.get('scope')!=='mcp.tools'||p.get('redirect_uri')!==callback||p.get('response_mode')!=='fragment'||req.method()!=='GET')error.push('auth');
   const target=callback+'#state='+encodeURIComponent(p.get('state'))+(scenario==='refuse'?'&error=access_denied':'&code=sample-fixture');
   return r.fulfill({status:200,contentType:'text/html',body:'<html><body><a id="response" href="'+target+'">Simulation</a></body></html>'});
  }
  if(url===eu+'/oauth2/token'){
   calls.push('exchange');const fields=new URLSearchParams(req.postData());
   if(fields.get('code')!=='sample-fixture'||fields.get('code_verifier')?.length!==43)error.push('exchange');
   return reply({token_type:'Bearer',scope:scenario==='wide'?'mcp.tools openid':'mcp.tools',access_token:'example-only'});
  }
  if(url===resource){
   const {id,method}=req.postDataJSON();calls.push(method);
   if(req.headers().authorization!=='Bearer example-only')error.push('bearer');
   if(method==='initialize')return reply({jsonrpc:'2.0',id,result:{protocolVersion:'2025-06-18'}});
   if(method==='notifications/initialized')return r.fulfill({status:202,headers,body:''});
   if(method==='tools/list')return reply({jsonrpc:'2.0',id,result:{tools:['querySportRecords','queryActivitySummary','queryEvoLab','downloadActivityFitFiles','createSingleWorkout'].map(name=>({name}))}});
  }
  if(url===eu+'/oauth2/revoke'){
   calls.push('revoke');if(new URLSearchParams(req.postData()).get('token')!=='example-only')error.push('revocation');
   return reply({},scenario==='uncertain'?400:200);
  }
  error.push('unexpected');return r.abort();
 });
 await page.goto(home+'temporaire.html');
 await page.getByText('R21F · EU · CONTEXTE',{exact:true}).waitFor();assert.equal(calls.length,0);
 await page.evaluate(k=>localStorage.setItem(k,JSON.stringify({candidate:'public-fixture',bits:'111100-',http:201,status:'ECART'})),key+'.replacement.v2');
 for(const [which,line] of [['success','CATALOGUE-1111 · REVOCATION-200'],['refuse','REFUS · SANS-ECHANGE'],
  ['wide','PORTEE · REVOCATION-200'],['uncertain','CATALOGUE-1111 · NON-CONFIRME']]){
  scenario=which;calls.length=0;
  await page.goto(home+'temporaire.html');
  assert.equal(await page.locator('button:enabled').count(),1);assert.equal(calls.length,0);
  await page.getByRole('button',{name:'Autoriser le test temporaire'}).click();
  await page.locator('#response').click();
  await page.locator('#code:not(:empty)').waitFor();
  const expected='R21F · EU · '+line;
  assert.equal(await page.locator('#code').textContent(),expected);
  assert.equal(page.url(),callback);
  const allow=['resource','issuer','authorize'];
  if(which!=='refuse'){
   allow.push('exchange');
   if(which!=='wide')allow.push('initialize','notifications/initialized','tools/list');
   allow.push('revoke');
  }
  assert.deepEqual(calls,allow);assert.deepEqual(error,[]);
  assert.equal(await page.evaluate(()=>sessionStorage.length),0);
  assert.equal(await page.evaluate(()=>localStorage.length),1);
  assert.ok(!await page.evaluate(()=>/example-only|sample-fixture/.test(document.body.textContent+JSON.stringify(localStorage))));
  await page.getByRole('button',{name:'Copier le résultat'}).click();
  await page.getByText('Résultat copié').waitFor();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),expected);
  for(const [width,height] of [[320,650],[360,740],[800,380]]){
   await page.setViewportSize({width,height});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await page.reload();await page.locator('#code:not(:empty)').waitFor();assert.deepEqual(calls,allow);
 }
 console.log('RESULT-UI R21F simulated consent, refusal, scope, revocation, no tool calls, clipboard and viewport OK');
}finally{await browser.close()}
