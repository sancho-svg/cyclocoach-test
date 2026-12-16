// R18H — session-local cache, only after complete integrity rechecks.
// No permanent index or private route export. Reopen requires a new verification.
import {inspectTechnicalInventory,publicSummary as summarize} from '../banc-r18g-fantome-references-locales/inventory.mjs';
import {verifiedStamp} from '../banc-r16y-integrite-reutilisation/session.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB,snapshot} from '../banc-r9k-storage/store.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function readLocal(){
 const seed=await readSeed(),db=await openDB();try{return {seed,s:await snapshot(db)}}finally{db.close()}
}
export function createInventorySession(){
 let cache=null,busy=false,epoch=0,passes=0;
 const clear=()=>{epoch++;cache=null};
 async function run({explicit=false,active=()=>true,progress=()=>{},refresh=false}={}){
  ck(explicit===true&&typeof navigator!=='undefined'&&!navigator.onLine&&active()&&!busy,'explicit-offline-required');
  const day=localDay(Date.now()),token=epoch,guard=()=>active()&&!navigator.onLine&&localDay(Date.now())===day&&token===epoch;
  busy=true;
  try{
   const first=await readLocal(),stamp=await verifiedStamp(first.seed,first.s,{active:guard});
   ck(guard(),'interrupted');
   const reused=!refresh&&cache!==null&&cache.day===day&&same(cache.stamp,stamp);
   let summary;
   if(reused)summary=cache.summary;
   else{
    cache=null;
    const r=await inspectTechnicalInventory(first.seed,first.s.files,{active:guard,progress});
    ck(guard()&&same(r.catalogSource,first.s.head.catalog)&&same(r.privateIndependentHashes,stamp.fingerprints),'catalog-divergent');
    summary=summarize({...r,localHistoryRead:true,originalFingerprintsRechecked:true});
    passes++;
   }
   const last=await readLocal(),after=await verifiedStamp(last.seed,last.s,{active:guard});
   ck(guard()&&same(stamp,after),'collection-changed');
   cache={day,stamp,summary:structuredClone(summary)};
   return {...structuredClone(summary),schema:'R18H-inventory-session-v1',fullInventories:passes,reused,networkAtEnd:false,activePrescription:false,referenceApproved:false,privateValuesExported:false};
  }catch(e){cache=null;throw e}finally{busy=false}
 }
 return Object.freeze({run,clear});
}
