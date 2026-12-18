// R21P: atomic cursor+queue on fictional data only; never a FIT or token store.
import {initialWindow,validState,acknowledge} from './sync-window.mjs';
import {scanFixture} from './sync-scan.mjs';
const schema='R21P-sync-store-v1';
const nat=n=>Number.isSafeInteger(n)&&n>=0;
const valid=r=>r&&Object.keys(r).sort().join()==='revision,schema,state'&&r.schema===schema&&nat(r.revision)&&validState(r.state);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function syncStore(adapter){
 async function guarded(fn){try{return await adapter.exclusive(fn)}catch{return {status:'STORAGE_REVIEW'}}}
 async function save(previous,state){
  const revision=previous===null?0:previous.revision+1;
  const next={schema,revision,state};
  if(!valid(next)||await adapter.cas(previous?.revision??null,next)!==true)return {status:'STORAGE_REVIEW'};
  if(!equal(await adapter.read(),next))return {status:'STORAGE_REVIEW'};
  return {status:'SAVED',revision};
 }
 return Object.freeze({
  // Only for an explicitly selected new fictional collection.
  initialize:()=>guarded(async()=>{
   const r=await adapter.read();
   if(r!==null)return {status:valid(r)?'EXISTS':'STORAGE_REVIEW'};
   return save(null,initialWindow());
  }),
  snapshot:()=>guarded(async()=>{
   const r=await adapter.read();
   return valid(r)?{status:'OK',record:r}:{status:r===null?'MISSING':'STORAGE_REVIEW'};
  }),
  scan:(now,online,send)=>guarded(async()=>{
   const r=await adapter.read();
   if(!valid(r))return {status:r===null?'MISSING':'STORAGE_REVIEW'};
   const result=await scanFixture(r.state,now,online,send);
   if(result.status!=='ACCEPTED')return {status:result.status,calls:result.calls};
   if(equal(result.state,r.state))return {status:'UNCHANGED',calls:result.calls,revision:r.revision};
   const saved=await save(r,result.state);
   return {...saved,calls:result.calls};
  }),
  acknowledge:(expectedRevision,row,evidence)=>guarded(async()=>{
   const r=await adapter.read();
   if(!valid(r))return {status:r===null?'MISSING':'STORAGE_REVIEW'};
   if(r.revision!==expectedRevision)return {status:'STALE'};
   const a=acknowledge(r.state,row,evidence);
   return a.status==='VERIFIED'?save(r,a.state):{status:'REVIEW'};
  })
 });
}
