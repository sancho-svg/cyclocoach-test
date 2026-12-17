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
