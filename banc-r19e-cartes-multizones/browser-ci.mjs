import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=dirname(fileURLToPath(import.meta.url));
const server=createServer(async(req,res)=>{
 try{const u=new URL(req.url,'http://localhost'),path=resolve(root,'.'+u.pathname);if(!path.startsWith(root+sep))throw Error('invalid path');
  const data=await readFile(path);res.writeHead(200,{'Content-Type':extname(path)==='.mjs'?'text/javascript':'text/html','Cache-Control':'no-store'});res.end(data);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
 browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext(),p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(String(e.message)));
 await p.goto('http://127.0.0.1:'+server.address().port+'/browser-test.html');
 await p.waitForFunction(()=>document.querySelector('#result').dataset.status,{},{timeout:20000});
 const state=await p.locator('#result').getAttribute('data-status'),result=await p.locator('#result').textContent();
 assert.equal(state,'passed',result);const d=JSON.parse(result);assert.equal(d.total,11);assert.equal(d.passed,11);assert.equal(d.routingAuthorized,false);assert.deepEqual(errors,[]);
 console.log(JSON.stringify(d));
 await ctx.close();
}finally{await browser?.close();await new Promise(r=>server.close(r));}
