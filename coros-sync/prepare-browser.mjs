import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {eu,home,resource,application} from './prepare.mjs';
const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:320,height:650},permissions:['clipboard-read','clipboard-write']});
 let attempts=0,getCount=0,mode='ok';const errors=[];
 const page=await ctx.newPage();page.setDefaultTimeout(5000);
 page.on('pageerror',()=>errors.push('page'));
 // Strict synthetic network, with no passthrough. Only fixture requests are fulfilled.
 await ctx.route('**/*',async r=>{
  const req=r.request(),url=req.url();
  const file=url.split('?')[0].split('#')[0].slice(home.length);
  if(url.startsWith(home)&&['preparer.html','preparer.mjs','prepare.mjs','retour.html','retour.mjs','reprise.html','reprise.mjs','reprise-ui.mjs','controle.mjs','controle-ui.mjs','controle.html','temporaire.mjs','catalogue.mjs'].includes(file))
   return r.fulfill({contentType:file.endsWith('html')?'text/html':'text/javascript',body:await readFile(new URL('./'+file,import.meta.url))});
  const headers={'access-control-allow-origin':'https://sancho-svg.github.io','access-control-allow-methods':'GET, POST','access-control-allow-headers':'Content-Type'};
  const reply=(obj,status=200)=>r.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(obj)});
  if(req.method()==='OPTIONS')return reply({});
  if(req.headers()['authorization']||req.headers()['cookie'])errors.push('credential');
  if(url===eu+'/.well-known/oauth-protected-resource/mcp'){
   getCount++;return reply({resource,authorization_servers:[eu],scopes_supported:['mcp.tools']});
  }
  if(url===eu+'/.well-known/oauth-authorization-server'){
   getCount++;return reply({issuer:eu,registration_endpoint:eu+'/connect/register',
    authorization_endpoint:eu+'/oauth2/authorize',token_endpoint:eu+'/oauth2/token',revocation_endpoint:eu+'/oauth2/revoke',
    code_challenge_methods_supported:['S256'],token_endpoint_auth_methods_supported:['none'],
    response_types_supported:['code'],grant_types_supported:['authorization_code'],scopes_supported:['mcp.tools']});
  }
  if(url===eu+'/connect/register'&&req.method()==='POST'){
   attempts++;
   assert.deepEqual(req.postDataJSON(),application);
   if(mode==='drop')return r.abort();
   if(mode==='short')return reply({client_id:'test-fixture',registration_access_token:'not-for-clipboard'},201);
   return reply({...application,client_id:'public-fixture',registration_access_token:'never-copy'},201);
  }
  errors.push('unexpected');return r.abort();
 });
 await page.goto(home+'preparer.html?utm_source=chatgpt.com');
 assert.equal(getCount,0);assert.equal(attempts,0);
 const start=()=>page.getByRole('button',{name:'Enregistrer CycloCoach AI'}).click();
 const expect=async code=>{await page.getByText('R21D · EU · '+code,{exact:true}).waitFor();assert.equal(await page.locator('button:enabled').count(),1)};
 await start();await expect('PRET');
 await page.getByRole('button',{name:'Copier le résultat'}).click();await page.getByText('Résultat copié').waitFor();
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'R21D · EU · PRET');
 assert.deepEqual(await page.evaluate(()=>Object.values(localStorage)),['public-fixture']);
 for(const [width,height] of [[320,650],[360,740],[800,380]]){
  await page.setViewportSize({width,height});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 await page.reload();await start();await expect('DEJA-PRET');assert.equal(attempts,1);
 await page.evaluate(()=>localStorage.clear());mode='drop';
 await page.reload();await start();await expect('A-VERIFIER');
 await page.reload();await start();await expect('A-VERIFIER');assert.equal(attempts,2);
 await page.goto(home+'retour.html?code=test#test');assert.equal(page.url(),home+'retour.html');
 assert.deepEqual(errors,[]);console.log('RESULT-UI R21D consent, public ID, duplicate and ambiguous response, callback OK');
 mode='short';
 await page.goto(home+'reprise.html');assert.equal(attempts,2);
 const retry=page.getByRole('button',{name:'Autoriser une nouvelle demande'});
 await retry.waitFor();assert.equal(await page.locator('button:enabled').count(),1);
 await retry.click();
 const result='R21D2 · EU · INCOMPLET · 201 · 11-----';
 await page.getByText(result,{exact:true}).waitFor();assert.equal(attempts,3);
 await page.getByRole('button',{name:'Copier le résultat'}).click();await page.getByText('Résultat copié').waitFor();
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),result);
 assert.ok(!(await page.evaluate(()=>JSON.stringify(localStorage))).includes('not-for-clipboard'));
 await page.reload();await page.getByText(result,{exact:true}).waitFor();assert.equal(attempts,3);
 await page.evaluate(()=>localStorage.clear());await page.reload();
 await page.getByText('R21D2 · EU · CONTEXTE',{exact:true}).waitFor();
 assert.equal(attempts,3);assert.deepEqual(errors,[]);
 console.log('RESULT-UI R21D2 opt-in, partial receipt, safe clipboard, reload, missing context OK');
 await page.evaluate(()=>localStorage.setItem('cyclocoach.coros.eu.client.v1.replacement.v2',
  JSON.stringify({candidate:'public-fixture',bits:'111100-',http:201,status:'ECART'})));
 const previousReads=getCount;
 await page.goto(home+'controle.html');
 await page.getByText('Essai terminé',{exact:true}).waitFor();
 assert.equal(await page.locator('button,form,a,script').count(),0);
 await page.reload();assert.equal(previousReads,getCount);assert.equal(attempts,3);
 assert.deepEqual(errors,[]);
 console.log('RESULT-UI R21E retired, no active controls or provider requests');
 // Exercise already-returning callbacks with synthetic state only.
 const state='a'.repeat(43);
 await page.evaluate(async state=>{
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(state));
  const digest=btoa(String.fromCharCode(...new Uint8Array(hash))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
  sessionStorage.setItem('cyclocoach.coros.eu.client.v1.r21e.denial',JSON.stringify({created:Date.now(),digest}));
 },state);
 await page.goto(home+'retour.html#error=access_denied&state='+state);
 await page.locator('#code:not(:empty)').waitFor();
 assert.equal(await page.locator('#code').textContent(),'R21E · EU · REFUS');
 assert.equal(page.url(),home+'retour.html');
 await page.getByRole('button',{name:'Copier le résultat'}).click();
 await page.getByText('Résultat copié').waitFor();
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'R21E · EU · REFUS');
 assert.equal(await page.evaluate(()=>sessionStorage.length),0);
 await page.reload();await page.getByText('R21E · EU · SESSION',{exact:true}).waitFor();
 assert.equal(attempts,3);assert.deepEqual(errors,[]);
 console.log('RESULT-UI R21E simulated denial, clean return and single-use state OK');
}finally{await browser.close()}
