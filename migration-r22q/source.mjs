import {read,req,live,referenceDescriptions,evidenceMatch} from './candidate-source.mjs';
import {canonical} from '../migration-r22k/proof.mjs';
import {token} from '../migration-r22k/delta-proof.mjs';
import {describe} from '../banc-r8c2-preuves/sources.mjs';
import {sha,json,pack} from './container.mjs';
import {parseGPX} from '../h5d810/h6g3g6c46-gpx.mjs';
import {verifyLibrary} from '../a27-r1-antoine-p2/player.mjs';
import {validate as validatePlanner} from '../h5d810/h6d2-planner.mjs';
import {validateTracking} from '../h5d810/h6d2-tracking.mjs';
import {validate as validateTrackingV2} from '../h5d810/h6g3a-tracking.mjs';
import {inspectTrace} from '../terrain-guide-g7/recorder.mjs';
const ck=(x,m='SCOPE')=>{if(!x)throw Error(m)},same=(a,b)=>canonical(a)===canonical(b),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const tables={
 gpx:['CycloCoach-GPX-C41-parcours',['gpx']],
 voice:['cyclocoach-antoine-p1-private',['voice']],
 ...Object.fromEntries([1,2,5,6,7].map(n=>['g'+n,['cyclocoach-terrain-guide-g'+n,n<5?['rides']:['rides','private-traces']]]))
};
async function readExtra(key,fn){
 const [name,stores]=tables[key];let db;
 try{db=await new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;r.onupgradeneeded=()=>{failed=true;r.transaction.abort();no(Error('ABSENT'))};r.onblocked=()=>{failed=true;no(Error('DB'))};r.onerror=()=>no(Error('DB'));r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)}});
 ck(db.objectStoreNames.length===stores.length&&stores.every(n=>db.objectStoreNames.contains(n)));return await fn(db);
 }finally{db?.close()}
}
const keys=(db,store,max)=>req(db,[store],t=>[t.objectStore(store).getAllKeys(undefined,max)]).then(r=>r[0]);
const get=(db,store,k)=>req(db,[store],t=>[t.objectStore(store).get(k)]).then(r=>r[0]);
const jsonPart=(kind,key,value)=>({kind,key,blob:json(value)});
export async function build({active=()=>true,progress=()=>{},expectedExact=151,verifyVoice=verifyLibrary}={}){
 const go=p=>{ck(active(),'INTERRUPTED');progress(p)};go('HISTORIQUE');const l=await live(active),known=new Set(l.catalog.manifest.activities.flatMap(a=>[a.primary.id,...(a.alternate?[a.alternate.id]:[])]));
 const parts=[],exact=[],missing=[];
 go('RAPPORTS');await read('candidate',async db=>{
  const ks=await keys(db,'rides',4001),[settings]=await req(db,['settings'],t=>[t.objectStore('settings').getAll(undefined,100)]);
  ck(ks.length===expectedExact+1&&ks.every(hex)&&new Set(ks).size===ks.length&&settings.length>0&&settings.length<100&&settings.every(x=>typeof x?.id==='string')&&new Set(settings.map(x=>x.id)).size===settings.length);
  for(const id of ks){ck(active(),'INTERRUPTED');const r=await get(db,'rides',id);ck(r?.id===id&&r.buffer instanceof ArrayBuffer&&r.buffer.byteLength>0&&r.buffer.byteLength<=32*1024**2&&await sha(r.buffer)===id,'FIT-HASH');
   parts.push(jsonPart('candidate-report',id,{id,report:r.report??null}));
   if(known.has(id)){exact.push(id);continue}
   const d=await describe(new Uint8Array(r.buffer),{active});ck(d.id===id);missing.push({id,description:d,blob:new Blob([r.buffer])});
  }
  ck(same(ks,await keys(db,'rides',4001))&&same(settings,(await req(db,['settings'],t=>[t.objectStore('settings').getAll(undefined,100)]))[0]),'CHANGED');
  parts.push(jsonPart('candidate-settings','settings',settings));
 });
 ck(exact.length===expectedExact&&missing.length===1);const row=missing[0];
 const refs=await referenceDescriptions(l,missing,active),matches=l.catalog.manifest.activities.filter(a=>a.reviewKey===row.description.reviewKey);
 ck(matches.length===1);const match=[matches[0].primary,matches[0].alternate].filter(Boolean).find(x=>evidenceMatch(row.description,refs.get(x.id)));ck(match,'MATCH');
 parts.push({kind:'alternate-fit',key:row.id,blob:row.blob});
 go('GPX');await readExtra('gpx',async db=>{const ks=await keys(db,'gpx',201);ck(ks.length>0&&ks.length<=200&&ks.every(hex));
 for(const id of ks){ck(active(),'INTERRUPTED');const r=await get(db,'gpx',id);ck(r?.id===id&&r.original instanceof Blob&&r.original.size<=20*1024**2&&typeof r.name==='string');const b=await r.original.arrayBuffer();ck(await sha(b)===id&&same(parseGPX(new Uint8Array(b)),r.parsed),'GPX');parts.push({kind:'gpx',key:id,blob:r.original,meta:{name:r.name,created:typeof r.created==='string'?r.created:null}})}
 ck(same(ks,await keys(db,'gpx',201)),'CHANGED')});
 go('VOIX');await readExtra('voice',async db=>{const ks=await keys(db,'voice',2),b=await get(db,'voice','pack');ck(same(ks,['pack'])&&b instanceof ArrayBuffer);await verifyVoice(b);parts.push({kind:'voice',key:'antoine',blob:new Blob([b])})});
 go('SUIVIS');for(const [k,v] of [['cyclocoach-h6d1-local-v1',validatePlanner],['cyclocoach-h6d2-tracking-v1',validateTracking],['cyclocoach-h6g3a2-tracking-v2',validateTrackingV2]]){
 const raw=localStorage.getItem(k);ck(typeof raw==='string'&&raw.length<=16*1024**2);v(JSON.parse(raw));ck(localStorage.getItem(k)===raw,'CHANGED');parts.push({kind:'legacy',key:k,blob:new Blob([raw])});
 }
 go('TERRAIN');for(const n of [1,2,5,6,7])await readExtra('g'+n,async db=>{
  const ks=await keys(db,'rides',101);ck(ks.length>0&&ks.length<=100&&ks.every(k=>typeof k==='string'&&k.length<=200));
  for(const id of ks){ck(active(),'INTERRUPTED');const v=await get(db,'rides',id);ck(v?.id===id&&v.version==='Terrain-guide-G'+n);parts.push(jsonPart('terrain-report',n+':'+id,v))}
  if(n>=5){const ts=await keys(db,'private-traces',101);ck(ts.length>0&&ts.length<=100&&ts.every(k=>ks.includes(k)));for(const id of ts){ck(active(),'INTERRUPTED');const v=await get(db,'private-traces',id);ck(v&&typeof v==='object');inspectTrace(v);parts.push(jsonPart('terrain-trace',n+':'+id,v))}ck(same(ts,await keys(db,'private-traces',101)),'CHANGED')}
  ck(same(ks,await keys(db,'rides',101)),'CHANGED')
 });
 go('SOURCE');const last=await live(active);ck(same(l.head,last.head)&&same(l.catalog.source,last.catalog.source),'CHANGED');
 go('EMPREINTES');return pack({source:await token(l.catalog),alternate:{id:row.id,primary:matches[0].primary.id,match:match.id},exact},parts,{active});
}
