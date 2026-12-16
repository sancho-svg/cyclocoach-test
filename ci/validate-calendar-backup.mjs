import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {runTests} from '../banc-r15g-sauvegarde-calendrier/tests.mjs';
const r=await runTests();console.log(JSON.stringify(r));assert.equal(r.total,11);assert.equal(r.passed,11);
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://127.0.0.1').pathname;if(p==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Fixture R15G</title>');return}if(!/^\/banc-[a-zA-Z0-9-]+\/[a-zA-Z0-9_-]+\.mjs$/.test(p)&&!/^\/banc-r4p18\/historique\/[a-zA-Z0-9_-]+\.mjs$/.test(p)&&!/^\/h5d810\/[a-zA-Z0-9_-]+\.mjs$/.test(p))throw Error();res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});res.end(await readFile(resolve(root,'.'+p)))}catch{res.writeHead(404);res.end()}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));let browser;
try{const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);browser=await chromium.launch({headless:true});const p=await browser.newPage();await p.goto('http://127.0.0.1:'+server.address().port);const b=await p.evaluate(async()=>{const {runBrowserTests}=await import('/banc-r15g-sauvegarde-calendrier/tests.mjs');return runBrowserTests()});console.log(JSON.stringify(b));assert.equal(b.total,5);assert.equal(b.passed,5)}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
