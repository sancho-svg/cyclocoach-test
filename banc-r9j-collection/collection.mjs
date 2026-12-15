// R9J: independent raw FITs; original ZIP is never enlarged by this reader.
import {verify,hash} from '../banc-r8f2-stockage/storage.mjs';
import {describe} from '../banc-r8c2-preuves/sources.mjs';
const check=(v,m)=>{if(!v)throw Error(m)};
const kinds=['road','indoor','virtual'],hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function interval(x){
 let k;try{k=JSON.parse(x.reviewKey)}catch{throw Error('Intervalle non qualifié')}
 check(Array.isArray(k)&&k.length===7&&Number.isSafeInteger(k[0])&&k[0]>=0&&Number.isSafeInteger(k[1])&&k[1]>0&&k[6]===x.kind,'Intervalle non qualifié');
 return [k[0]*1000,k[0]*1000+k[1]];
}
export function catalogManifest(base,rows){
 check(base?.schema==='R8F-private-manifest-v1'&&Array.isArray(base.activities)&&Array.isArray(rows),'Catalogue invalide');
 const ids=new Set(),intervals=[],activities=base.activities.slice(),typeCounts={...base.plan.typeCounts};
 for(const a of activities){ids.add(a.id);if(a.alternate)ids.add(a.alternate.id);intervals.push(interval(a));}
 for(const a of rows){
  check(hex(a.id)&&kinds.includes(a.kind)&&!ids.has(a.id),'Doublon ou type inconnu');ids.add(a.id);
  intervals.push(interval(a));typeCounts[a.kind]++;
  activities.push({id:a.id,kind:a.kind,primary:{source:'coros',id:a.id},alternate:null,proof:'coros-only',reviewKey:a.reviewKey});
 }
 intervals.sort((a,b)=>a[0]-b[0]);let end=-Infinity;
 for(const [a,b] of intervals){check(a>=end,'Activités superposées : examen nécessaire');end=Math.max(end,b)}
 const n=rows.length,p=base.plan;
 return {...base,activities,plan:{...p,typeCounts,corosFiles:p.corosFiles+n,additionalCoros:p.additionalCoros+n,plannedActivityEntries:p.plannedActivityEntries+n,originalFilesRepresented:p.originalFilesRepresented+n}};
}
export async function buildCatalog(seed,files,{active=()=>true,progress=()=>{}}={}){
 check(Array.isArray(files),'Liste de FIT requise');
 const guard=()=>check(active(),'Interruption');guard();await verify(seed,{active});
 const initial=JSON.parse(seed.index),rows=[];
 for(let i=0;i<files.length;i++){
  guard();const f=files[i];check(f instanceof Blob&&f.size>=14&&f.size<=16*1024*1024,'FIT hors limites');
  const bytes=new Uint8Array(await f.arrayBuffer());guard();const d=await describe(bytes,{active});
  check(d.reviewKey!==null,'Métadonnées FIT insuffisantes');rows.push({id:d.id,kind:d.kind,reviewKey:d.reviewKey});progress(i+1,files.length);
 }
 const manifest=catalogManifest(initial,rows),catalogHash=await hash(new TextEncoder().encode(JSON.stringify({schema:'R9J-raw-catalog-v1',baseIndex:seed.indexHash,rows})));guard();
 return {manifest,rows,source:[seed.jsonHash,seed.zipHash,catalogHash]};
}
