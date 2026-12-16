// R18J — resolve a private candidate against the same verified collection.
// No substitution with another activity or alternate recording; no writes.
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {directory,extract} from '../banc-r8b-sources/zip.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {reviewObservedRoute} from '../banc-r17v-fantome-bornes-observees/review.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export async function resolveCandidate(seed,files,stamp,candidate,{active=()=>true,inflate}={}){
 ck(active()&&hex(candidate?.id)&&['coros','cyclocoach'].includes(candidate.source)&&Array.isArray(files)&&Array.isArray(stamp?.fingerprints)&&stamp.fingerprints.length===files.length,'candidate-unqualified');
 let raw=null;
 async function accept(bytes){
  ck(active()&&bytes.byteLength>=14&&bytes.byteLength<=16*1024*1024,'original-unqualified');
  if(await hash(bytes)!==candidate.id)return;
  ck(active()&&raw===null,'original-duplicated');raw=bytes.slice().buffer;
 }
 if(candidate.source==='cyclocoach'){
  const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await seed.json.arrayBuffer()));
  ck(doc?.format==='CycloCoach'&&doc.version===1&&Array.isArray(doc.rides),'archive-unqualified');
  for(const r of doc.rides.filter(r=>r.id===candidate.id)){
   ck(typeof r.fit==='string'&&r.fit.length>=28&&r.fit.length<=32*1024*1024&&r.fit.length%2===0&&/^[0-9a-f]+$/.test(r.fit),'legacy-original-unqualified');
   await accept(Uint8Array.from({length:r.fit.length/2},(_,i)=>parseInt(r.fit.slice(i*2,i*2+2),16)));
  }
 }else{
  const indices=stamp.fingerprints.map((id,i)=>id===candidate.id?i:-1).filter(i=>i>=0);
  ck(indices.length<=1,'original-duplicated');
  if(indices.length===1)await accept(new Uint8Array(await files[indices[0]].arrayBuffer()));
  else{
   const z=await seed.zip.arrayBuffer();
   for(const e of directory(z)){ck(active(),'interrupted');if(!e.directory&&/\.fit$/i.test(e.name))await accept(await extract(z,e,{active,inflate}))}
  }
 }
 ck(active()&&raw!==null,'original-not-found');checkEnvelope(raw);
 const m=readFIT(raw),s=m.find(x=>x.global===18)?.fields,r=reviewObservedRoute(m,{active});
 ck(r.status==='observed-section-candidate'&&r.trace.gaps.length===0&&s[2]===candidate.startFitSeconds&&r.trace.elapsedS===candidate.observedElapsedS&&r.trace.lengthM===candidate.observedLengthM&&r.trace.startOffsetMs===candidate.startOffsetMs&&r.trace.endOffsetMs===candidate.endOffsetMs&&active(),'reference-evidence-divergent');
 return {schema:'R18J-private-original-v1',id:candidate.id,raw,trace:r.trace,referenceScope:'observed-section-only',referenceApproved:false,fullSessionReplayProven:false,activePrescription:false,realExecutionAuthorized:false};
}
export function publicSummary(r){return {schema:r.schema,status:'original-recovered',referenceScope:r.referenceScope,referenceApproved:false,fullSessionReplayProven:false,activePrescription:false,privateValuesExported:false}}
