// R18H — session-local cache, only after complete integrity rechecks.
// No permanent index or private route export. Reopen requires a new verification.
import {inspectTechnicalInventory,publicSummary as summarize} from './inventory.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {hash,verify} from '../banc-r8f2-stockage/storage.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB,snapshot} from '../banc-r9k-storage/store.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {resolveCandidate} from '../banc-r18j-fantome-original-verifie/resolve.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function readLocal(){
 const seed=await readSeed(),db=await openDB();try{return {seed,s:await snapshot(db)}}finally{db.close()}
}
async function verifiedStamp(seed,s,{active,phase,final=false}){
 const base=sourceIdentity(seed);
 ck(seed.json instanceof Blob&&seed.zip instanceof Blob&&typeof seed.index==='string'&&s.head?.schema==='R9K-head-v1'&&s.files.length>0&&s.head.count===s.files.length&&same(s.head.base,base)&&s.files.every(f=>f instanceof Blob),'source-invalid');
 const basic={base:[...base],head:s.head,archiveSizes:[seed.json.size,seed.zip.size,seed.index.length],fileSizes:s.files.map(f=>f.size)};
 ck(active(),'interrupted');phase(final?'archives-finales':'empreintes-archives');
 await verify(seed,{active});
 const fingerprints=[];
 for(const file of s.files){ck(active(),'interrupted');fingerprints.push(await hash(await file.arrayBuffer()));phase(final?'originaux-finaux':'empreintes-originaux',fingerprints.length,s.files.length);}
 ck(active(),'interrupted');return {...basic,fingerprints};
}
export function createInventorySession(){
 let cache=null,busy=false,epoch=0,passes=0;
 const clear=()=>{epoch++;cache=null};
 async function run({explicit=false,active=()=>true,progress=()=>{},refresh=false,requestedId=null,phase=()=>{}}={}){
  ck(explicit===true&&typeof navigator!=='undefined'&&!navigator.onLine&&active()&&!busy,'explicit-offline-required');
  const day=localDay(Date.now()),token=epoch,guard=()=>active()&&!navigator.onLine&&localDay(Date.now())===day&&token===epoch;
  busy=true;
  try{
   phase('ouverture');
   const first=await readLocal(),stamp=await verifiedStamp(first.seed,first.s,{active:guard,phase});
   ck(guard(),'interrupted');
   const reused=!refresh&&cache!==null&&cache.day===day&&same(cache.stamp,stamp);
   let summary,privateReview;
   if(reused){summary=cache.summary;privateReview=cache.privateReview;}
   else{
    cache=null;
    const r=await inspectTechnicalInventory(first.seed,first.s.files,{active:guard,progress,phase});
    ck(guard()&&same(r.catalogSource,first.s.head.catalog)&&same(r.privateIndependentHashes,stamp.fingerprints),'catalog-divergent');
    summary=summarize({...r,localHistoryRead:true,originalFingerprintsRechecked:true});
    privateReview=r.privateReview;
    passes++;
   }
   let original=null;
   if(requestedId!==null){const candidate=privateReview?.candidates.find(c=>c.id===requestedId);ck(candidate,'reference-not-in-inventory');original=await resolveCandidate(first.seed,first.s.files,stamp,candidate,{active:guard});}
   phase('relecture');
   const last=await readLocal(),after=await verifiedStamp(last.seed,last.s,{active:guard,phase,final:true});
   ck(guard()&&same(stamp,after),'collection-changed');
   cache={day,stamp,summary:structuredClone(summary),privateReview:structuredClone(privateReview)};
   return {...structuredClone(summary),schema:'R18J-inventory-session-v1',fullInventories:passes,reused,networkAtEnd:false,activePrescription:false,referenceApproved:false,privateValuesExported:false,...(original?{privateOriginal:original}:{})};
  }catch(e){cache=null;throw e}finally{busy=false}
 }
 async function review(options={}){const summary=await run({...options,requestedId:null});ck(cache&&options.active?.()!==false&&!navigator.onLine,'review-interrupted');return {schema:'R18I-private-review-v1',summary,privateReview:structuredClone(cache.privateReview),referenceApproved:false,activePrescription:false,realExecutionAuthorized:false};}
 async function resolve(id,options={}){ck(typeof id==='string'&&/^[a-f0-9]{64}$/.test(id),'invalid-id');const r=await run({...options,requestedId:id});return r.privateOriginal;}
 return Object.freeze({run:(options={})=>run({...options,requestedId:null}),review,resolve,clear});
}
