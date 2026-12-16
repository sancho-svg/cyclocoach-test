// R16G: local, read-only qualification of selected FITs; no inferred protocol.
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {verify,hash} from '../banc-r8f2-stockage/storage.mjs';
import {directory,extract} from '../banc-r8b-sources/zip.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {classifyActivity} from '../banc-r4p18/historique/a22v3--historique--activity.mjs';
import {sourceIndex,consume,coverage} from '../banc-r8g-lecture/reader.mjs';
import {chooseWindows} from '../banc-r5-intervalles/intervals.mjs';
import {auditSettings} from '../banc-r8e-parametres/settings.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB,inspect} from '../banc-r9k-storage/store.mjs';
import {requireCollection} from '../banc-r9l-direct/reader.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const EPOCH=631065600000;
function decode(s){ck(typeof s==='string'&&s.length>=28&&s.length<=32*1024*1024&&s.length%2===0&&/^[0-9a-f]+$/.test(s),'invalid-hex');return Uint8Array.from({length:s.length/2},(_,i)=>parseInt(s.slice(i*2,i*2+2),16))}
export function describeCandidate(messages,kind){
 const sessions=messages.filter(x=>x.global===18),rows=messages.filter(x=>x.global===20);
 ck(sessions.length===1&&rows.length>0&&classifyActivity(messages).type===kind,'invalid-session');
 const s=sessions[0].fields,gate=chooseWindows(messages),c=coverage(rows);
 ck(s[5]===2&&Number.isSafeInteger(s[2])&&Number.isSafeInteger(s[7])&&s[7]>0,'invalid-session-time');
 const startMs=EPOCH+s[2]*1000,endMs=startMs+s[7];
 ck(Number.isSafeInteger(startMs)&&Number.isSafeInteger(endMs),'invalid-time');
 let previous=-Infinity,ordered=true,missing=0;
 for(const {fields:f} of rows){const t=f[253];if(!Number.isSafeInteger(t)){missing++;continue}if(t<=previous||t<s[2]||t>s[2]+Math.ceil(s[7]/1000))ordered=false;previous=t}
 return {kind,date:localDay(startMs),startMs,endMs,strictTimer:gate.strict,orderedUniqueTimestamps:ordered&&missing===0,records:c.records,counts:c.counts,continuous20minWindowPresent:gate.strict&&gate.windows.some(([a,b])=>b-a>=1200),protocolVerified:false,sensorProvenanceVerified:false,calibrationVerified:false,assessmentEligible:false,ftpWatts:null};
}
export async function inspectCandidates(seed,files,{ids=[],active=()=>true,progress=()=>{},inflate}={}){
 ck(Array.isArray(ids)&&ids.length<=20&&ids.every(hex)&&new Set(ids).size===ids.length,'invalid-selection');
 const guard=()=>ck(active(),'interrupted');guard();await verify(seed,{active});
 const catalog=await buildCatalog(seed,files,{active}),manifest=catalog.manifest,sources=sourceIndex(manifest);
 const selected=new Set(ids);ck(ids.every(id=>manifest.activities.some(a=>a.primary.id===id)),'not-primary');
 const read={cyclocoach:0,coros:0,primary:0,alternate:0},inventory=[],candidates=[];
 async function visit(bytes,source,declaredId){
  guard();const raw=bytes.slice().buffer;checkEnvelope(raw);const id=await hash(raw);guard();ck(declaredId===undefined||declaredId===id,'hash-divergent');
  const m=readFIT(raw),kind=classifyActivity(m).type,entry=consume(sources[source],id,kind),rows=m.filter(x=>x.global===20);
  ck(rows.length>0,'empty-fit');read[source]++;read[entry.role]++;
  if(entry.role==='primary'){
   const session=m.filter(x=>x.global===18);ck(session.length===1,'invalid-session');
   const start=EPOCH+session[0].fields[2]*1000;ck(Number.isSafeInteger(start),'invalid-time');
   inventory.push({id,kind,date:localDay(start)});
   if(selected.has(id)){candidates.push({id,...describeCandidate(m,kind)});selected.delete(id)}
  }
  progress(read.primary+read.alternate,manifest.plan.originalFilesRepresented);guard();
 }
 let doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await seed.json.arrayBuffer()));guard();
 ck(doc?.format==='CycloCoach'&&doc.version===1&&Array.isArray(doc.rides)&&Array.isArray(doc.settings)&&doc.rides.length===manifest.plan.legacyFiles,'invalid-archive');
 ck(same(auditSettings(doc.settings),manifest.settingsAudit),'settings-divergent');
 for(const r of doc.rides)await visit(decode(r.fit),'cyclocoach',r.id);doc=null;
 const z=await seed.zip.arrayBuffer();for(const e of directory(z)){guard();const b=await extract(z,e,{active,inflate});if(!e.directory&&/\.fit$/i.test(e.name))await visit(b,'coros')}
 for(let i=0;i<files.length;i++){guard();await visit(new Uint8Array(await files[i].arrayBuffer()),'coros',catalog.rows[i].id)}
 ck(sources.cyclocoach.size===0&&sources.coros.size===0&&selected.size===0&&read.primary===manifest.activities.length&&read.alternate===manifest.plan.paired&&read.primary+read.alternate===manifest.plan.originalFilesRepresented,'inventory-incomplete');
 guard();return {schema:'R16G-candidate-evidence-v1',catalogSource:catalog.source,inventory:inventory.sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id)),candidates,read,integrityVerified:true,primaryCountedOnce:true,readOnly:true,protocolVerified:false,assessmentEligible:false,activePrescription:false};
}
async function stored(active){const seed=await readSeed(),db=await openDB();try{return {seed,col:requireCollection(seed,await inspect(db,seed,{active}))}}finally{db.close()}}
export async function inspectLocalCandidates({explicit=false,ids=[],active=()=>true,progress=()=>{}}={}){
 ck(explicit===true&&typeof navigator!=='undefined'&&!navigator.onLine&&active(),'explicit-offline-required');
 const guard=()=>active()&&!navigator.onLine;
 const a=await stored(guard),r=await inspectCandidates(a.seed,a.col.files,{ids,active:guard,progress}),b=await stored(guard);
 ck(guard()&&same(a.col.head,b.col.head)&&same(r.catalogSource,b.col.catalog.source),'collection-changed');
 return {...r,localHistoryRead:true};
}
export function publicSummary(r){return {schema:r.schema,activities:r.inventory.length,selected:r.candidates.length,strictTimerCount:r.candidates.filter(x=>x.strictTimer).length,integrityVerified:r.integrityVerified,localHistoryRead:r.localHistoryRead===true,protocolVerified:false,assessmentEligible:false,activePrescription:false,privateValuesExported:false}}
