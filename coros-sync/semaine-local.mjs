// Dedicated worker. No authorization material. IndexedDB read-only on existing DBs.
import {DB_NAME,readCandidate} from '../banc-r8f2-stockage/storage.mjs';
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {preview} from './semaine.mjs';
const direct='cyclocoach-r9k-independent-fits-v1';
const check=v=>{if(!v)throw Error('INDEX')};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function existing(name,job){
 const db=await new Promise((ok,no)=>{
  const req=indexedDB.open(name);
  req.onupgradeneeded=()=>req.transaction.abort();
  req.onerror=()=>no(Error('INDEX'));
  req.onsuccess=()=>ok(req.result);
 });
 try{return await job(db)}finally{db.close()}
}
async function extra(db){
 return new Promise((ok,no)=>{
  const tx=db.transaction('fits','readonly'),s=tx.objectStore('fits');
  const keys=s.getAllKeys(undefined,10002),values=s.getAll(undefined,10002);
  tx.onabort=()=>no(Error('INDEX'));
  tx.oncomplete=()=>{
   const k=keys.result,v=values.result,n=k.length-1;
   if(!k.length)return ok({head:null,files:[]});
   if(n<1||n>10000||k[n]!=='head'||k.slice(0,n).some((x,i)=>x!==i+1))return no(Error('INDEX'));
   ok({head:v[n],files:v.slice(0,n)});
  };
 });
}
async function read(){
 const names=async()=> (await indexedDB.databases()).map(x=>x.name).filter(x=>[DB_NAME,direct].includes(x)).sort();
 const list=await names();
 if(!list.includes(DB_NAME)){check(!list.includes(direct));return null}
 const seed=await existing(DB_NAME,readCandidate);check(seed);
 const snapshot=()=>list.includes(direct)?existing(direct,extra):{head:null,files:[]};
 const {head,files}=await snapshot();
 check(files.reduce((n,x)=>n+x.size,0)<=64*1024*1024);
 const catalog=await buildCatalog(seed,files);
 const base=[seed.jsonHash,seed.zipHash,seed.indexHash];
 check(same(head,files.length?{schema:'R9K-head-v1',base,catalog:[...catalog.source],count:files.length}:null));
 check(same(list,await names()));
 const latest=await existing(DB_NAME,readCandidate);
 check(same(base,[latest.jsonHash,latest.zipHash,latest.indexHash])&&same(head,(await snapshot()).head));
 return catalog.manifest;
}
self.onmessage=async({data})=>{
 try{
  const catalog=await read();
  self.postMessage({code:catalog?'INDEX-OK':'INDEX-ABSENT',summary:preview(data,catalog)});
 }catch{self.postMessage({code:'INDEX-A-VERIFIER',summary:preview(data,null)})}
};
