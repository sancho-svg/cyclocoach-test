// C67: conservative geographic reuse. Never treat a partial overlap as coverage.
import {loadZones,coverage,validateData,MAX_BYTES} from './h6g3g6c44-map.mjs';
import {inspectLocal} from './h6g3g6c66-reuse.mjs';
import {mergeMissing,importLocal} from './h6g3g6c64-pack.mjs';
const bytes=raw=>new TextEncoder().encode(JSON.stringify(raw)).length;
export function rectangle(id){if(typeof id!=='string')return null;const b=id.split(',').map(Number);return b.length===4&&b.every(Number.isFinite)&&b.join(',')===id&&b[0]>=-90&&b[2]<=90&&b[1]>=-180&&b[3]<=180&&b[0]<b[2]&&b[1]<b[3]?b:null;}
export function contains(a,b){return !!(a&&b&&a[0]<=b[0]&&a[1]<=b[1]&&a[2]>=b[2]&&a[3]>=b[3]);}
const area=b=>(b[2]-b[0])*(b[3]-b[1]);
// Only keys are enumerated. Existing storage schema is unchanged.
export async function listZoneKeys(indexed=globalThis.indexedDB){if(!indexed)throw Error('Stockage local indisponible');const db=await new Promise((ok,no)=>{const r=indexed.open('CycloCoach-GPX-cartes-C44-isole',1);r.onupgradeneeded=()=>r.result.createObjectStore('zones',{keyPath:'zoneId'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);r.onblocked=()=>no(Error('Base cartes bloquée'));});try{return await new Promise((ok,no)=>{const t=db.transaction('zones','readonly'),r=t.objectStore('zones').getAllKeys();t.oncomplete=()=>ok(r.result);t.onabort=()=>no(t.error||Error('Inventaire annulé'));t.onerror=()=>no(t.error);});}finally{db.close();}}
function roadInside(v,b){return [...v.ways.values()].some(w=>w.tags?.highway&&w.nodes.some(id=>{const p=v.nodes.get(id);return p&&p.lat>=b[0]&&p.lat<=b[2]&&p.lon>=b[1]&&p.lon<=b[3];}));}
export async function reuseGeographic(plan,{load=loadZones,keys=listZoneKeys,commit=importLocal,check=()=>{}}={}){
 const prior=await inspectLocal(plan,{load});check();
 if(!prior.missing.length)return {exact:prior.preserved,geographic:0,missing:[],coverage:prior.coverage,added:0};
 const existing=await load(plan);check();
 // Recheck the second read (other tabs may have added records).
 const current=await inspectLocal(plan,{load:async()=>existing});check();
 const keyList=await keys();check();
 const candidates=keyList.map(id=>({id,bbox:rectangle(id)})).filter(x=>x.bbox).sort((a,b)=>area(a.bbox)-area(b.bbox)||a.id.localeCompare(b.id));
 const add=[];let examined=0;const attempted=new Map();
 for(const z of current.missing){
  for(const src of candidates){if(src.id===z.id||!contains(src.bbox,z.bbox))continue;check();
   // Bound total candidate reads and avoid retaining entire source inventory in memory.
   if(examined>=500)break;
   if(attempted.has(src.id)&&attempted.get(src.id)===false)continue;
   examined++;
   let r;try{[r]=await load({zones:[src]});}catch(e){throw e;}check();
   if(!r||r.zoneId!==src.id)continue;
   try{
    const v=validateData(r.raw);if(!v.roads||!Number.isSafeInteger(r.bytes)||r.bytes<0||r.bytes>MAX_BYTES){attempted.set(src.id,false);continue;}
    if(!roadInside(v,z.bbox))continue;
    // Copy, not a new download. Preserve the age and declared provenance of the source.
    const record={...r,zoneId:z.id,bytes:bytes(r.raw),sourceZoneId:r.sourceZoneId||src.id,reusedFromZoneId:src.id,localSource:'C67 · réutilisation géographique ; couverture source non certifiée'};
    mergeMissing(plan,existing,[...add,record]);add.push(record);break;
   }catch{/* incompatible, invalid or over budget: try another source; never overwrite */}
  }
 }
 check();const committed=add.length?await commit(plan,add):{add:[]};check();
 const after=await inspectLocal(plan,{load});check();
 return {exact:current.preserved,geographic:committed.add.length,added:committed.add.length,missing:after.missing,coverage:after.coverage};
}
// Network only after local reuse and explicit consent; each validated zone is committed atomically.
export async function prepareSmart(plan,{consent=false,download,load=loadZones,keys=listZoneKeys,commit=importLocal,check=()=>{},signal,onLocal=()=>{},onProgress=()=>{},pause=()=>new Promise(r=>setTimeout(r,1500))}={}){
 const guard=()=>{if(signal?.aborted)throw Error('Préparation interrompue ; cartes existantes conservées');check();};
 const local=await reuseGeographic(plan,{load,keys,commit,check:guard});onLocal(local);guard();
 if(!local.missing.length||!consent)return {...local,downloaded:0,needsConsent:!!local.missing.length};
 if(typeof download!=='function')throw Error('Téléchargement indisponible');let downloaded=0;
 for(const z of local.missing){guard();const before=await inspectLocal(plan,{load});guard();if(!before.missing.some(x=>x.id===z.id))continue;
  const r=await download(z,{signal});guard();if(r?.zoneId!==z.id)throw Error('Réponse de zone incohérente');
  const normalized={...r,bytes:bytes(r.raw)};const result=await commit(plan,[normalized]);downloaded+=result.add.length;onProgress(result.coverage);guard();await pause();
 }
 const final=await inspectLocal(plan,{load});guard();return {...local,coverage:final.coverage,missing:final.missing,downloaded,needsConsent:false};
}
