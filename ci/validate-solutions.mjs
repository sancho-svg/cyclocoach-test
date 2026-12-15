// Run actual browser IndexedDB tests on an isolated loopback origin, with synthetic records only.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {runLedgerTests} from '../banc-r10w-solutions/ledger-tests.mjs';
import {webcrypto} from 'node:crypto';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const r=await runLedgerTests();assert.equal(r.total,21);assert.equal(r.passed,r.total,JSON.stringify(r.checks.filter(x=>!x.ok)));console.log('R10X logique et sauvegarde : '+r.passed+'/'+r.total);
const server=createServer(async(req,res)=>{try{
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 if(path==='/'){res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});res.end('<!doctype html><meta charset="utf-8"><title>Fixtures R10X</title>');return}
 if(!/^\/(?:banc-r10[a-z-]+|banc-central)\/[A-Za-z0-9._-]+\.mjs$/.test(path))throw Error('Chemin refusé');
 const p=resolve(root,'.'+path);if(!p.startsWith(root+sep))throw Error('Chemin refusé');
 const b=await readFile(p);res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});res.end(b);
 }catch{res.writeHead(404);res.end('Not found')}});
await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok)});
let browser;
try{
 const prefix=process.env.CYCLOCOACH_PLAYWRIGHT;assert.ok(prefix);
 const {chromium}=await import(pathToFileURL(resolve(prefix,'node_modules/playwright/index.mjs')).href);
 browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({timezoneId:'Europe/Paris'}),page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(String(e.message)));
 await page.goto('http://127.0.0.1:'+server.address().port+'/');
 const result=await page.evaluate(async()=>{const {runStorageTests,runLedgerTests}=await import('/banc-r10w-solutions/ledger-tests.mjs');return {storage:await runStorageTests(),logic:await runLedgerTests()}});
 assert.equal(result.storage.total,9);assert.equal(result.storage.passed,9,JSON.stringify(result.storage.checks.filter(x=>!x.ok)));
 assert.equal(result.logic.passed,21);assert.equal(result.logic.total,21);assert.deepEqual(errors,[]);
 console.log('R10X navigateur : 9/9 transactions IndexedDB et 21/21 logique et sauvegarde ; fixtures uniquement.');
 await ctx.close();
}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
