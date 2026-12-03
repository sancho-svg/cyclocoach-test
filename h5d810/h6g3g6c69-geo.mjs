// C69: union of declared rectangles, conservative with holes and conflicting OSM versions.
import {loadZones,validateData,combine,MAX_BYTES} from './h6g3g6c44-map.mjs';
import {inspectLocal} from './h6g3g6c66-reuse.mjs';
import {rectangle,contains,listZoneKeys,reuseGeographic} from './h6g3g6c67-geo.mjs';
import {mergeMissing,importLocal} from './h6g3g6c64-pack.mjs';
const bytes=raw=>new TextEncoder().encode(JSON.stringify(raw)).length;
export function intersection(a,b){if(!a||!b)return null;const c=[Math.max(a[0],b[0]),Math.max(a[1],b[1]),Math.min(a[2],b[2]),Math.min(a[3],b[3])];return c[0]<c[2]&&c[1]<c[3]?c:null;}
// Sweep latitude strips, checking longitude intervals. No tolerance that could hide a gap.
export function uncovered(target,rects){const rs=rects.map(b=>intersection(target,b)).filter(Boolean);const cuts=[...new Set([target[0],target[2],...rs.flatMap(b=>[b[0],b[2]])])].sort((a,b)=>a-b),out=[];
 for(let i=1;i<cuts.length;i++){const s=cuts[i-1],n=cuts[i];let x=target[1];const intervals=rs.filter(b=>b[0]<=s&&b[2]>=n).sort((a,b)=>a[1]-b[1]);for(const b of intervals){if(b[1]>x)out.push([s,x,n,b[1]]);x=Math.max(x,b[3]);}if(x<target[3])out.push([s,x,n,target[3]]);}return out;}
const roadInside=(v,b)=>[...v.ways.values()].some(w=>w.tags?.highway&&w.nodes.some(id=>{const p=v.nodes.get(id);return p&&p.lat>=b[0]&&p.lat<=b[2]&&p.lon>=b[1]&&p.lon<=b[3];}));
const area=b=>(b[2]-b[0])*(b[3]-b[1]);
export async function reuseTargeted(plan,{load=loadZones,keys=listZoneKeys,commit=importLocal,check=()=>{}}={}){
 const first=await reuseGeographic(plan,{load,keys,commit,check});check();if(!first.missing.length)return {...first,union:0,partial:0,holes:[],partialSources:[]};
 const existing=await load(plan);check();const current=await inspectLocal(plan,{load:async()=>existing});check();
 const candidates=(await keys()).map(id=>({id,bbox:rectangle(id)})).filter(x=>x.bbox);check();
 let reads=0,partial=0;const additions=[],holes=[],partialSources=[];
 for(const z of current.missing){const picked=[],rects=[];let total=0;let missing=uncovered(z.bbox,[]);
  const sorted=candidates.filter(s=>s.id!==z.id&&intersection(s.bbox,z.bbox)).sort((a,b)=>area(intersection(b.bbox,z.bbox))-area(intersection(a.bbox,z.bbox))||a.id.localeCompare(b.id));
  for(const src of sorted){if(reads>=500||picked.length>=32)break;if(!missing.some(b=>intersection(b,src.bbox)))continue;check();reads++;const [r]=await load({zones:[src]});check();if(!r||r.zoneId!==src.id)continue;
   try{const v=validateData(r.raw),size=bytes(r.raw);if(!v.roads||!roadInside(v,intersection(z.bbox,src.bbox))||size>MAX_BYTES||total+size>MAX_BYTES)continue;
    combine([...picked,r]);picked.push(r);rects.push(src.bbox);total+=size;missing=uncovered(z.bbox,rects);if(!missing.length)break;
   }catch{/* invalid or incompatible source: leave uncovered rather than invent coverage */}
  }
  if(missing.length){if(picked.length){partial++;partialSources.push({zoneId:z.id,ids:picked.map(r=>r.zoneId)});}holes.push({zoneId:z.id,rectangles:missing});continue;}
  try{const merged=combine(picked),raw=merged.raw;if(!roadInside(merged,z.bbox))throw Error('Sans route');const size=bytes(raw);if(size>MAX_BYTES)throw Error('Budget');const dates=picked.map(r=>r.receivedAt);const receivedAt=dates.every(d=>typeof d==='string'&&Number.isFinite(Date.parse(d)))?dates.sort((a,b)=>Date.parse(a)-Date.parse(b))[0]:null;
   const record={zoneId:z.id,raw,bytes:size,receivedAt,sourceZoneIds:[...new Set(picked.flatMap(r=>r.sourceZoneIds||[r.sourceZoneId||r.zoneId]))],reusedFromZoneIds:picked.map(r=>r.zoneId),localSource:'C69 · union locale ; couverture déclarative non certifiée'};
   mergeMissing(plan,existing,[...additions,record]);additions.push(record);
  }catch{holes.push({zoneId:z.id,rectangles:[z.bbox]});}
 }
 check();const committed=additions.length?await commit(plan,additions):{add:[]};check();const after=await inspectLocal(plan,{load});check();return {exact:first.exact,geographic:first.geographic,union:committed.add.length,added:first.added+committed.add.length,partial,partialSources,holes:holes.filter(h=>after.missing.some(z=>z.id===h.zoneId)),missing:after.missing,coverage:after.coverage};
}
// A partial zone is committed only after all missing rectangles have been received,
// their data validated and the union checked. No temporary sub-zone writes.
export async function prepareTargeted(plan,{consent=false,download,load=loadZones,keys=listZoneKeys,commit=importLocal,check=()=>{},signal,onLocal=()=>{},onProgress=()=>{},pause=()=>new Promise(r=>setTimeout(r,1500))}={}){
 const guard=()=>{if(signal?.aborted)throw Error('Préparation interrompue ; cartes existantes conservées');check();};
 guard();const local=await reuseTargeted(plan,{load,keys,commit,check:guard});onLocal(local);guard();
 if(!local.missing.length||!consent)return {...local,downloaded:0,requests:0,targeted:0,needsConsent:!!local.missing.length};
 if(typeof download!=='function')throw Error('Téléchargement indisponible');
 const jobs=local.missing.map(z=>({z,ids:local.partialSources.find(x=>x.zoneId===z.id)?.ids||[],holes:local.holes.find(x=>x.zoneId===z.id)?.rectangles||[z.bbox]}));
 if(jobs.reduce((n,j)=>n+j.holes.length,0)>100)throw Error('Plus de 100 rectangles manquants : fractionner la préparation. Aucun téléchargement lancé.');
 let downloaded=0,requests=0,targeted=0,traffic=0;
 for(const {z,ids,holes} of jobs){guard();const before=await inspectLocal(plan,{load});guard();if(!before.missing.some(x=>x.id===z.id))continue;
  const sources=[];let sourceBytes=0;
  for(const id of ids){const bbox=rectangle(id);if(!bbox||!intersection(bbox,z.bbox))throw Error('Source locale incohérente');const [r]=await load({zones:[{id,bbox}]});guard();if(!r||r.zoneId!==id||!roadInside(validateData(r.raw),intersection(bbox,z.bbox)))throw Error('Source locale indisponible ou invalide ; relancer la préparation.');sourceBytes+=bytes(r.raw);if(sourceBytes>MAX_BYTES)throw Error('Budget de fusion dépassé');sources.push(r);}
  combine(sources);
  const missing=uncovered(z.bbox,ids.map(rectangle));
  if(JSON.stringify(missing)!==JSON.stringify(holes))throw Error('Couverture locale modifiée ; relancer la préparation.');
  const fresh=[];
  for(const bbox of missing){guard();const q={id:bbox.join(','),bbox};if(traffic>=MAX_BYTES)throw Error('Budget de téléchargement de 64 Mio atteint.');const r=await download(q,{signal});guard();if(r?.zoneId!==q.id)throw Error('Réponse de rectangle incohérente');const v=validateData(r.raw);if(!v.roads||!roadInside(v,bbox))throw Error('Rectangle téléchargé sans route vérifiable ; zone non enregistrée.');const size=bytes(r.raw);traffic+=Math.max(size,Number.isSafeInteger(r.bytes)&&r.bytes>=0?r.bytes:0);if(traffic>MAX_BYTES||sourceBytes+fresh.reduce((n,x)=>n+x.bytes,0)+size>MAX_BYTES)throw Error('Budget de téléchargement ou de fusion de 64 Mio dépassé.');fresh.push({...r,bytes:size});requests++;guard();await pause();guard();}
  if(uncovered(z.bbox,[...ids.map(rectangle),...missing]).length)throw Error('Couverture incomplète ; aucune écriture de cette zone.');
  const all=[...sources,...fresh],merged=combine(all),size=bytes(merged.raw);if(!roadInside(merged,z.bbox)||size>MAX_BYTES)throw Error('Fusion invalide ou trop volumineuse');
  const dates=all.map(r=>r.receivedAt),receivedAt=dates.every(d=>typeof d==='string'&&Number.isFinite(Date.parse(d)))?dates.sort((a,b)=>Date.parse(a)-Date.parse(b))[0]:null;
  const record={zoneId:z.id,raw:merged.raw,bytes:size,receivedAt,sourceZoneIds:[...new Set(all.flatMap(r=>r.sourceZoneIds||[r.sourceZoneId||r.zoneId]))],reusedFromZoneIds:ids,downloadedRectangles:missing,localSource:'C69 · couverture déclarative ; '+(ids.length?'complément ciblé':'zone entière')+' ; navigation non validée'};
  guard();const result=await commit(plan,[record]);downloaded+=result.add.length;if(ids.length)targeted+=result.add.length;onProgress(result.coverage);guard();
 }
 const final=await inspectLocal(plan,{load});guard();return {...local,coverage:final.coverage,missing:final.missing,holes:local.holes.filter(h=>final.missing.some(z=>z.id===h.zoneId)),downloaded,requests,targeted,needsConsent:false};
}
