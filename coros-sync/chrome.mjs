import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {docs,decision,capability,origin} from './discovery.mjs';
const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();
 const base='https://sancho-svg.github.io/cyclocoach-test/banc-r20h-transitions/';
 const response=await page.goto(base,{timeout:20000});
 if(!response?.ok()||page.url()!==base)throw Error('test-origin-unavailable');
 const results=[];
 for(const path of docs){
  const r=await page.evaluate(async url=>{
   try{
    const res=await fetch(url,{credentials:'omit',mode:'cors',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!res.ok)return {status:res.status};
    const reader=res.body.getReader(),decoder=new TextDecoder();let text='',n=0;
    while(true){
     const {done,value}=await reader.read();if(done)break;
     n+=value.length;if(n>65536){await reader.cancel();return {status:res.status,error:'size'}}
     text+=decoder.decode(value,{stream:true});
    }
    try{return {status:res.status,data:JSON.parse(text+decoder.decode())}}catch{return {status:res.status,error:'invalid'}}
   }catch{return {status:null,error:'unavailable'}}
  },origin+path);
  const x={path,status:r.status,error:r.error,info:r.data?capability(path,r.data):undefined};
  results.push(x);console.log('CHROME',JSON.stringify(x));
 }
 console.log('CHROME-RESULT',JSON.stringify(decision(results)));
}finally{await browser.close()}

// Exercise only the UI on a local HTTP server with synthetic responses.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const local=createServer(async(req,res)=>{
 if(!['/index.html','/app.mjs','/regional.mjs','/discovery.mjs','/routing.mjs'].includes(req.url)){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':req.url.endsWith('html')?'text/html':'text/javascript'});
 res.end(await readFile(new URL('.'+req.url,import.meta.url)));
});
await new Promise(r=>local.listen(0,'127.0.0.1',r));
const second=await chromium.launch({headless:true});
try{
 const ctx=await second.newContext({viewport:{width:320,height:650},permissions:['clipboard-read','clipboard-write']});
 const p=await ctx.newPage(),error=[];p.setDefaultTimeout(5000);
 let count=0;p.on('pageerror',()=>error.push('page'));
 await p.route('https://mcp.coros.com/**',async route=>{
  const r=route.request();
  if(!docs.some(s=>origin+s===r.url())||r.method()!=='GET'||r.headers()['authorization']||r.headers()['cookie'])error.push('request');
  count++;
  await route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},contentType:'application/json',body:JSON.stringify(r.url().endsWith('authorization-server')?{
   issuer:origin,authorization_endpoint:origin+'/authorize',token_endpoint:origin+'/token',registration_endpoint:origin+'/register',
   token_endpoint_auth_methods_supported:['none'],code_challenge_methods_supported:['S256'],response_types_supported:['code']
  }:{resource:origin+'/mcp',authorization_servers:[origin]})});
 });
 await p.goto('http://127.0.0.1:'+local.address().port+'/index.html');
 if(count||await p.locator('button:enabled').count()!==1)throw Error('consent');
 await p.getByRole('button',{name:'Vérifier la connexion COROS'}).click();
 await p.getByText('Informations publiques compatibles').waitFor();
 await p.getByRole('button',{name:'Copier le code'}).click();await p.getByText('Code copié').waitFor();
 if(count!==3||error.length||await p.evaluate(()=>navigator.clipboard.readText())!=='R21C · GLOBAL · 200.200.200 · 1111111')throw Error('read');
 for(const [width,height] of [[320,650],[360,740],[800,380]]){
  await p.setViewportSize({width,height});if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('width');
 }
 await p.unrouteAll({behavior:'wait'});
 let failures=0;
 await p.route('https://mcp.coros.com/**',route=>{failures++;return route.abort()});
 await p.reload();await p.locator('button').click();await p.getByText('Lecture incomplète').waitFor();
 if(failures!==3||await p.locator('output').textContent()!=='R21C · ? · X.X.X · 0000000')throw Error('offline');
 await p.unrouteAll({behavior:'wait'});
 let delayed=0;
 await p.route('https://mcp.coros.com/**',async route=>{
  delayed++;await new Promise(r=>setTimeout(r,700));await route.abort().catch(()=>{});
 });
 await p.reload();
 await Promise.all([p.waitForRequest(r=>r.url().startsWith(origin+'/')),p.locator('button').click()]);
 await p.getByRole('button',{name:'Interrompre'}).click();
 await p.getByText('Test interrompu').waitFor();
 await p.unrouteAll({behavior:'wait'});
 if(delayed!==1||await p.locator('output').textContent()!=='')throw Error('cancel');
 console.log('RESULT-UI consent, copy, offline, cancel, viewport OK');
}finally{await second.close();local.close()}
await import('./prepare-browser.mjs');
await import('./temporaire-browser.mjs');
await import('./relance-browser.mjs');
await import('./continuite-browser.mjs');
await import('./journal-browser.mjs');

await import('./sync-store-browser.mjs');
