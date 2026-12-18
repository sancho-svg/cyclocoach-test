import {verify,hash} from '../banc-r8f2-stockage/storage.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {requireCollection} from '../banc-r9l-direct/reader.mjs';
import {validate as validateRecovery} from '../banc-r9o-recovery/restore.mjs';
import {canonical} from '../migration-r22k/proof.mjs';
import {parseGPX} from '../h5d810/h6g3g6c46-gpx.mjs';
import {verifyLibrary} from '../a27-r1-antoine-p2/player.mjs';
import {validate as validatePlanner} from '../h5d810/h6d2-planner.mjs';
import {validateTracking} from '../h5d810/h6d2-tracking.mjs';
import {validate as validateTrackingV2} from '../h5d810/h6g3a-tracking.mjs';
import {inspectTrace} from '../terrain-guide-g7/recorder.mjs';
const names={
 seed:['cyclocoach-r8f-archives-isolated-v1',['archive']],
 live:['cyclocoach-r9k-independent-fits-v1',['fits']],
 root:['CycloCoach',['rides','settings']],
 candidate:['CycloCoach-H5-D810-CANDIDATE',['rides','settings']],
 external:['cyclocoach-r9r-external-recovery-v1',['recovery']],
 gpx:['CycloCoach-GPX-C41-parcours',['gpx']],
 voice:['cyclocoach-antoine-p1-private',['voice']],
 ...Object.fromEntries([1,2,5,6,7].map(n=>['g'+n,['cyclocoach-terrain-guide-g'+n,n<5?['rides']:['rides','private-traces']]]))
};
const ck=(x,m='REVIEW')=>{if(!x)throw Error(m)};
const same=(a,b)=>canonical(a)===canonical(b),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
async function read(key,fn){
 const [name,stores]=names[key];let db;
 try{db=await new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;
 r.onupgradeneeded=()=>{failed=true;r.transaction.abort();no(Error('ABSENT'))};
 r.onblocked=()=>{failed=true;no(Error('DB'))};r.onerror=()=>no(Error('DB'));r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)}});
 ck(db.objectStoreNames.length===stores.length&&stores.every(n=>db.objectStoreNames.contains(n)));
 return await fn(db);
 }finally{db?.close()}
}
function request(db,stores,fn){return new Promise((ok,no)=>{const t=db.transaction(stores,'readonly'),rs=fn(t);t.oncomplete=()=>ok(rs.map(r=>r.result));t.onabort=()=>no(Error('DB'))})}
async function only(key,store,id){return read(key,async db=>{const [r,n]=await request(db,[store],t=>[t.objectStore(store).get(id),t.objectStore(store).count()]);ck(r&&n===1);return r})}
async function live(){
 const seed=await only('seed','archive','candidate');await verify(seed);
 const [k,v]=await read('live',db=>request(db,['fits'],t=>[t.objectStore('fits').getAllKeys(undefined,10002),t.objectStore('fits').getAll(undefined,10002)]));
 const n=k.length-1;ck(n>=1&&n<=10000&&k[n]==='head'&&k.slice(0,n).every((x,i)=>x===i+1));const files=v.slice(0,n),catalog=await buildCatalog(seed,files);requireCollection(seed,{head:v[n],files,catalog});
 return {seed,catalog,head:v[n]};
}
const ids=c=>new Set(c.manifest.activities.flatMap(a=>[a.primary.id,...(a.alternate?[a.alternate.id]:[])]));
export function coverage(keys,known){ck(Array.isArray(keys)&&keys.every(hex)&&new Set(keys).size===keys.length);return keys.filter(id=>!known.has(id)).length}
export function sizeBand(bytes){ck(Number.isSafeInteger(bytes)&&bytes>=0);return bytes===0?'0':bytes<=8*1024**2?'1':bytes<=32*1024**2?'2':bytes<=64*1024**2?'3':bytes<=128*1024**2?'4':'5'}
function settingsMap(a){ck(Array.isArray(a)&&a.length<100&&a.every(x=>typeof x?.id==='string')&&new Set(a.map(x=>x.id)).size===a.length);return new Map(a.map(r=>[r.id,r]))}
export function diffSettings(a,b){const x=settingsMap(a),y=settingsMap(b);return [...new Set([...x.keys(),...y.keys()])].filter(k=>!same(x.get(k)??null,y.get(k)??null)).length}
async function candidate(known,active){
 const root=await read('root',db=>request(db,['settings'],t=>[t.objectStore('settings').getAll(undefined,100)]));
 return read('candidate',async db=>{
 const [keys,settings]=await request(db,['rides','settings'],t=>[t.objectStore('rides').getAllKeys(undefined,4001),t.objectStore('settings').getAll(undefined,100)]);
 ck(keys.length>0&&keys.length<=4000);const missing=coverage(keys,known);
 for(const id of keys){ck(active(),'INTERRUPTED');const [r]=await request(db,['rides'],t=>[t.objectStore('rides').get(id)]);ck(r?.id===id&&r.buffer instanceof ArrayBuffer&&r.buffer.byteLength>0&&r.buffer.byteLength<=32*1024**2&&await hash(r.buffer)===id)}
 const [after,s2]=await request(db,['rides','settings'],t=>[t.objectStore('rides').getAllKeys(undefined,4001),t.objectStore('settings').getAll(undefined,100)]);
 ck(same(keys,after)&&same(settings,s2));return {status:missing?'D':'C',settings:diffSettings(settings,root[0])};
 });
}
async function gpx(active){
 return read('gpx',async db=>{
 const [keys]=await request(db,['gpx'],t=>[t.objectStore('gpx').getAllKeys(undefined,201)]);ck(keys.length>0&&keys.length<=200&&keys.every(hex));let bytes=0;
 for(const id of keys){ck(active(),'INTERRUPTED');const [r]=await request(db,['gpx'],t=>[t.objectStore('gpx').get(id)]);ck(r?.id===id&&r.original instanceof Blob&&r.original.size<=20*1024**2&&typeof r.name==='string'&&r.name.length<=1024);const b=await r.original.arrayBuffer();ck(await hash(b)===id);const parsed=parseGPX(new Uint8Array(b));ck(same(parsed,r.parsed));bytes+=b.byteLength}
 const [after]=await request(db,['gpx'],t=>[t.objectStore('gpx').getAllKeys(undefined,201)]);ck(same(keys,after));return sizeBand(bytes);
 });
}
async function voice(){const b=await only('voice','voice','pack');ck(b instanceof ArrayBuffer);const r=await verifyLibrary(b);ck(r.count===152);return sizeBand(b.byteLength)}
const legacy=[['cyclocoach-h6d1-local-v1',validatePlanner],['cyclocoach-h6d2-tracking-v1',validateTracking],['cyclocoach-h6g3a2-tracking-v2',validateTrackingV2]];
async function legacyStatus(){return legacy.map(([k,validator])=>{try{const raw=localStorage.getItem(k);if(raw===null)return 'A';ck(raw.length<=16*1024**2);validator(JSON.parse(raw));return localStorage.getItem(k)===raw?'V':'R'}catch{return 'R'}}).join('')}
async function terrain(n,active){
 return read('g'+n,async db=>{
 const stores=n<5?['rides']:['rides','private-traces'];const [keys,...rest]=await request(db,stores,t=>stores.map(s=>t.objectStore(s).getAllKeys(undefined,101)));ck(keys.length>0&&keys.length<=100&&keys.every(k=>typeof k==='string'&&k.length<=200));let bytes=0;
 for(const id of keys){ck(active(),'INTERRUPTED');const [v]=await request(db,['rides'],t=>[t.objectStore('rides').get(id)]);ck(v?.id===id&&v.version==='Terrain-guide-G'+n);const raw=JSON.stringify(v);ck(raw.length<=16*1024**2);bytes+=new TextEncoder().encode(raw).length}
 let trace='A';
 if(n>=5){const tk=rest[0];ck(tk.length<=100&&tk.every(k=>keys.includes(k)));let valid=0,continuous=0;for(const id of tk){ck(active(),'INTERRUPTED');const [v]=await request(db,['private-traces'],t=>[t.objectStore('private-traces').get(id)]);const raw=JSON.stringify(v);ck(typeof raw==='string'&&raw.length<=32*1024**2);bytes+=new TextEncoder().encode(raw).length;const a=inspectTrace(v);if(a.valid)valid++;if(a.continuous)continuous++}trace=!tk.length?'A':continuous===tk.length?'C':valid===tk.length?'V':valid?'M':'I'}
 const after=await request(db,stores,t=>stores.map(s=>t.objectStore(s).getAllKeys(undefined,101)));ck(same(after,[keys,...rest]));return {size:sizeBand(bytes),trace};
 });
}
export async function audit(progress=()=>{},active=()=>true){
 const go=phase=>{ck(active(),'INTERRUPTED');progress(phase)};
 go('SOURCE');const l=await live(),known=ids(l.catalog);
 const phase=async(label,fn,empty)=>{go(label);try{return await fn()}catch{return empty}};
 const cand=await phase('CANDIDATE',()=>candidate(known,active),{status:'R',settings:'X'});
 const ext=await phase('EXTERNE',async()=>{const r=await validateRecovery(await only('external','recovery','external'));return same(sourceIdentity(r.seed),sourceIdentity(l.seed))&&coverage([...ids(r.collection.catalog)],known)===0?'C':'D'},'R');
 const gp=await phase('GPX',()=>gpx(active),'R'),vo=await phase('VOIX',voice,'R'),ls=await phase('SUIVIS',legacyStatus,'RRR');
 const field=[];for(const n of [1,2,5,6,7])field.push(await phase('TERRAIN-'+n,()=>terrain(n,active),{size:'R',trace:'R'}));
 go('RECHECK');const after=await live();ck(same(l.head,after.head)&&same(l.catalog.source,after.catalog.source),'CHANGED');
 return {candidate:cand.status,settings:cand.settings,external:ext,gpx:gp,voice:vo,legacy:ls,field:field.map(x=>x.size).join(''),traces:field.slice(2).map(x=>x.trace).join('')};
}
export function line(r){return 'R22O · CAND-'+r.candidate+'-'+r.settings+' · EXT-'+r.external+' · GPX-'+r.gpx+' · VOIX-'+r.voice+' · LS-'+r.legacy+' · TERRAIN-'+r.field+' · TRACES-'+r.traces+' · NON-ACTIVE'}
