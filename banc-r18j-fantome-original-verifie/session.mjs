// R18H — session-local cache, only after complete integrity rechecks.
// No permanent index or private route export. Reopen requires a new verification.
import {inspectTechnicalInventory,publicSummary as summarize} from '../banc-r18i-fantome-references-privees/inventory.mjs';
import {verifiedStamp} from '../banc-r16y-integrite-reutilisation/session.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB,snapshot} from '../banc-r9k-storage/store.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {resolveCandidate} from './resolve.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function readLocal(){
 const seed=await readSeed(),db=await openDB();try{return {seed,s:await snapshot(db)}}finally{db.close()}
}
export function createInventorySession(){
 let cache=null,busy=false,epoch=0,passes=0;
 const clear=()=>{epoch++;cache=null};
 async function run({explicit=false,active=()=>true,progress=()=>{},refresh=false,requestedId=null}={}){
  ck(explicit===true&&typeof navigator!=='undefined'&&!navigator.onLine&&active()&&!busy,'explicit-offline-required');
  const day=localDay(Date.now()),token=epoch,guard=()=>active()&&!navigator.onLine&&localDay(Date.now())===day&&token===epoch;
  busy=true;
  try{
   const first=await readLocal(),stamp=await verifiedStamp(first.seed,first.s,{active:guard});
   ck(guard(),'interrupted');
   const reused=!refresh&&cache!==null&&cache.day===day&&same(cache.stamp,stamp);
   let summary,privateReview;
   if(reused){summary=cache.summary;privateReview=cache.privateReview;}
   else{
    cache=null;
    const r=await inspectTechnicalInventory(first.seed,first.s.files,{active:guard,progress});
    ck(guard()&&same(r.catalogSource,first.s.head.catalog)&&same(r.privateIndependentHashes,stamp.fingerprints),'catalog-divergent');
    summary=summarize({...r,localHistoryRead:true,originalFingerprintsRechecked:true});
    privateReview=r.privateReview;
    passes++;
   }
   let original=null;
   if(requestedId!==null){const candidate=privateReview?.candidates.find(c=>c.id===requestedId);ck(candidate,'reference-not-in-inventory');original=await resolveCandidate(first.seed,first.s.files,stamp,candidate,{active:guard});}
   const last=await readLocal(),after=await verifiedStamp(last.seed,last.s,{active:guard});
   ck(guard()&&same(stamp,after),'collection-changed');
   cache={day,stamp,summary:structuredClone(summary),privateReview:structuredClone(privateReview)};
   return {...structuredClone(summary),schema:'R18J-inventory-session-v1',fullInventories:passes,reused,networkAtEnd:false,activePrescription:false,referenceApproved:false,privateValuesExported:false,...(original?{privateOriginal:original}:{})};
  }catch(e){cache=null;throw e}finally{busy=false}
 }
 async function review(options={}){const summary=await run({...options,requestedId:null});ck(cache&&options.active?.()!==false&&!navigator.onLine,'review-interrupted');return {schema:'R18I-private-review-v1',summary,privateReview:structuredClone(cache.privateReview),referenceApproved:false,activePrescription:false,realExecutionAuthorized:false};}
 async function resolve(id,options={}){ck(typeof id==='string'&&/^[a-f0-9]{64}$/.test(id),'invalid-id');const r=await run({...options,requestedId:id});return r.privateOriginal;}
 return Object.freeze({run:(options={})=>run({...options,requestedId:null}),review,resolve,clear});
}
