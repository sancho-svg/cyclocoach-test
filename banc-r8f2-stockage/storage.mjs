// R8F: isolated immutable archive staging, never the active application database.
export const DB_NAME='cyclocoach-r8f-archives-isolated-v1';
const STORE='archive',KEY='candidate';
const check=(x,m)=>{if(!x)throw Error(m)};
const isHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export async function hash(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')}
export function eligible(summary,audit){
 return summary?.schema==='R8D-migration-plan-v1'&&summary.planReviewable===true&&summary.reservations===0&&summary.overlappingEntries===0&&summary.unqualifiedIntervals===0&&summary.legacyOnly===0&&summary.plannedActivityEntries>0&&summary.typeCounts.unknown===0&&audit?.schema==='R8E-settings-audit-v1'&&audit.settingsValuesValidated===true&&audit.invalid===0&&audit.unknown===0&&audit.duplicates===0;
}
export function validateManifest(m){
 check(m?.schema==='R8F-private-manifest-v1'&&Array.isArray(m.activities)&&m.activities.length>0&&m.activities.length<=4000&&eligible(m.plan,m.settingsAudit),'Plan non admissible');
 check(m.activities.length===m.plan.plannedActivityEntries&&new Set(m.activities.map(x=>x.id)).size===m.activities.length,'Index incohérent');
 const legacy=new Set(),coros=new Set();let pair=0;
 for(const x of m.activities){
  check(isHash(x.id)&&x.primary?.id===x.id&&['road','indoor','virtual'].includes(x.kind)&&['cyclocoach','coros'].includes(x.primary.source),'Entrée invalide');
  const target=x.primary.source==='cyclocoach'?legacy:coros;check(!target.has(x.id),'Référence dupliquée');target.add(x.id);
  if(x.alternate!==null){check(x.primary.source==='cyclocoach'&&x.alternate.source==='coros'&&isHash(x.alternate.id)&&!coros.has(x.alternate.id)&&['binary','records','indoor-no-distance'].includes(x.proof),'Association invalide');coros.add(x.alternate.id);pair++;}
 }
 check(legacy.size===m.plan.legacyFiles&&coros.size===m.plan.corosFiles&&pair===m.plan.paired&&legacy.size+coros.size===m.plan.originalFilesRepresented,'Inventaire incomplet');
 return true;
}
export async function seal(json,zip,manifest,{active=()=>true}={}){
 check(json instanceof Blob&&zip instanceof Blob&&json.size>0&&zip.size>0&&json.size<=128*1024*1024&&zip.size<=128*1024*1024,'Archives hors limites');
 validateManifest(manifest);const guard=()=>check(active(),'Interruption');guard();
 const index=JSON.stringify(manifest),jsonHash=await hash(await json.arrayBuffer());guard();const zipHash=await hash(await zip.arrayBuffer());guard();const indexHash=await hash(new TextEncoder().encode(index));guard();
 return {schema:'R8F-isolated-archive-v1',json,zip,index,jsonHash,zipHash,indexHash};
}
export async function verify(bundle,{active=()=>true}={}){
 check(bundle?.schema==='R8F-isolated-archive-v1'&&bundle.json instanceof Blob&&bundle.zip instanceof Blob&&typeof bundle.index==='string'&&[bundle.jsonHash,bundle.zipHash,bundle.indexHash].every(isHash),'Archive isolée non reconnue');
 const guard=()=>check(active(),'Interruption');guard();
 check(bundle.index.length>0&&bundle.index.length<=16*1024*1024,'Index hors limites');
 check(bundle.json.size>0&&bundle.zip.size>0&&bundle.json.size<=128*1024*1024&&bundle.zip.size<=128*1024*1024,'Archives hors limites');
 const indexHash=await hash(new TextEncoder().encode(bundle.index));guard();
 check(indexHash===bundle.indexHash,'Empreinte du texte exact de l’index incorrecte');
 const manifest=JSON.parse(bundle.index);validateManifest(manifest);
 const jsonHash=await hash(await bundle.json.arrayBuffer());guard();
 check(jsonHash===bundle.jsonHash,'Empreinte archive JSON incorrecte');
 const zipHash=await hash(await bundle.zip.arrayBuffer());guard();
 check(zipHash===bundle.zipHash,'Empreinte archive ZIP incorrecte');
 return {schema:'R8F-storage-review-v1',activities:manifest.activities.length,originalFilesRepresented:manifest.plan.originalFilesRepresented,legacyIdsPreserved:manifest.plan.legacyIdsPreserved,settingsCategories:manifest.settingsAudit.valid,jsonBytes:bundle.json.size,zipBytes:bundle.zip.size,archivesVerified:2,indexVerified:true,isolated:true,activeApplicationModified:false,restoreAuthorized:false,learningEligible:false,persisted:true};
}
export function openDB(name=DB_NAME){
 check(name===DB_NAME||name.startsWith(DB_NAME+'-fixture-'),'Base interdite');
 return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let blocked=false;r.onupgradeneeded=()=>{r.result.createObjectStore(STORE)};r.onblocked=()=>{blocked=true;no(Error('Base occupée'))};r.onerror=()=>no(Error('Ouverture impossible'));r.onsuccess=()=>{if(blocked){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)};});
}
export function addCandidate(db,bundle,{active=()=>true,abortForTest=false}={}){
 check(db.name===DB_NAME||db.name.startsWith(DB_NAME+'-fixture-'),'Base interdite');
 check(!abortForTest||db.name.startsWith(DB_NAME+'-fixture-'),'Annulation de test interdite');
 check(active(),'Interruption');
 return new Promise((ok,no)=>{const tx=db.transaction(STORE,'readwrite');let failure=false;
 const abort=()=>{failure=true;try{tx.abort()}catch{}};
 const monitor=setInterval(()=>{if(!active())abort()},25);
 const finish=()=>clearInterval(monitor);
 tx.oncomplete=()=>{finish();if(failure)no(Error('Interruption'));else ok()};
 tx.onabort=()=>{finish();no(Error('Transaction annulée : archive déjà présente ou écriture impossible'))};
 try{const r=tx.objectStore(STORE).add(bundle,KEY);r.onsuccess=()=>{if(abortForTest||!active())abort()};}catch{abort();}
 });
}
export function readCandidate(db){
 return new Promise((ok,no)=>{const tx=db.transaction(STORE,'readonly'),r=tx.objectStore(STORE).get(KEY);tx.oncomplete=()=>ok(r.result??null);tx.onabort=()=>no(Error('Relecture impossible'));});
}
export async function stage(bundle,{active=()=>true}={}){
 const db=await openDB();try{await addCandidate(db,bundle,{active});}finally{db.close();}
 return reviewStored({active});
}
export async function reviewStored({active=()=>true}={}){
 const db=await openDB();let bundle;try{bundle=await readCandidate(db);}finally{db.close();}
 check(bundle!==null,'Aucune archive isolée enregistrée');return verify(bundle,{active});
}
export function dropFixture(name){
 check(name.startsWith(DB_NAME+'-fixture-'),'Suppression interdite');
 return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>ok();r.onerror=r.onblocked=()=>no(Error('Nettoyage du test impossible'));});
}
