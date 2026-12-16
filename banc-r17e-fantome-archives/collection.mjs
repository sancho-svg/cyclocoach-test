// R17E — verified historical collection, single inventory pass, bounded candidate retention.
// Only simulation selection is exposed. Original files are never modified.
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {directory,extract} from '../banc-r8b-sources/zip.mjs';
import {sourceIndex} from '../banc-r8g-lecture/reader.mjs';
import {auditSettings} from '../banc-r8e-parametres/settings.mjs';
import {shortlist,selectGhost} from '../banc-r17d-fantome-selection/selection.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function decode(s){ck(typeof s==='string'&&s.length>=28&&s.length<=32*1024*1024&&s.length%2===0&&/^[0-9a-f]+$/.test(s),'invalid-hex');return Uint8Array.from({length:s.length/2},(_,i)=>parseInt(s.slice(i*2,i*2+2),16))}
export async function inspectGhostCollection(seed,files,{mode,limits,now,used=[],active=()=>true,progress=()=>{},inflate}={}){
 ck(mode==='simulation'&&active(),'simulation-required');
 const catalog=await buildCatalog(seed,files,{active}),manifest=catalog.manifest,sources=sourceIndex(manifest),list=shortlist({mode,catalog,limits,now,used});
 const wanted=new Map(list.candidates.map(c=>[c.id,c.source])),saved=new Map(),read={primary:0,alternate:0,cyclocoach:0,coros:0};let retained=0;
 async function visit(bytes,source,declaredId){
  ck(active()&&bytes.length>=14&&bytes.length<=16*1024*1024,'invalid-original');
  const id=await hash(bytes);ck(active()&&(declaredId===undefined||id===declaredId),'hash-divergent');
  const entry=sources[source].get(id);ck(entry,'unknown-or-duplicate-original');sources[source].delete(id);read[source]++;read[entry.role]++;
  if(wanted.get(id)===source&&entry.role==='primary'){
   ck(!saved.has(id)&&retained+bytes.length<=48*1024*1024,'candidate-memory-limit');
   saved.set(id,new Blob([bytes]));retained+=bytes.length;
  }
  progress(read.primary+read.alternate,manifest.plan.originalFilesRepresented);ck(active(),'interrupted');
 }
 let doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await seed.json.arrayBuffer()));
 ck(doc?.format==='CycloCoach'&&doc.version===1&&Array.isArray(doc.rides)&&Array.isArray(doc.settings)&&doc.rides.length===manifest.plan.legacyFiles&&same(auditSettings(doc.settings),manifest.settingsAudit),'archive-divergent');
 for(const r of doc.rides)await visit(decode(r.fit),'cyclocoach',r.id);doc=null;
 const z=await seed.zip.arrayBuffer();
 for(const e of directory(z)){ck(active(),'interrupted');const b=await extract(z,e,{active,inflate});if(!e.directory&&/\.fit$/i.test(e.name))await visit(b,'coros')}
 for(let i=0;i<files.length;i++){ck(active(),'interrupted');await visit(new Uint8Array(await files[i].arrayBuffer()),'coros',catalog.rows[i].id)}
 ck(sources.cyclocoach.size===0&&sources.coros.size===0&&read.primary===manifest.activities.length&&read.alternate===manifest.plan.paired&&read.primary+read.alternate===manifest.plan.originalFilesRepresented&&saved.size===wanted.size,'inventory-divergent');
 const result=await selectGhost({mode,catalog,limits,now,used,active,resolveOriginal:async(id,source)=>wanted.get(id)===source&&saved.has(id)?await saved.get(id).arrayBuffer():null});
 ck(active(),'interrupted');
 return {...result,read,catalogSource:catalog.source,archiveIntegrityVerified:true,primaryProvenanceVerified:!!result.candidate,originalsPreserved:true,collectionReadOnly:true,activePrescription:false};
}
export function publicSummary(r){return {schema:'R17E-ghost-collection-v1',status:r.status,activities:r.read.primary,alternateOriginals:r.read.alternate,matchingMetadata:r.matchingMetadata,inspected:r.inspected,archiveIntegrityVerified:r.archiveIntegrityVerified,primaryProvenanceVerified:r.primaryProvenanceVerified,originalsPreserved:true,privateValuesExported:false,activePrescription:false,simulation:true}}
