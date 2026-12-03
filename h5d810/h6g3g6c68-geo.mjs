// C68: union of declared rectangles, conservative with holes and conflicting OSM versions.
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
export async function reuseUnion(plan,{load=loadZones,keys=listZoneKeys,commit=importLocal,check=()=>{}}={}){
 const first=await reuseGeographic(plan,{load,keys,commit,check});check();if(!first.missing.length)return {...first,union:0,partial:0,holes:[]};
 const existing=await load(plan);check();const current=await inspectLocal(plan,{load:async()=>existing});check();
 const candidates=(await keys()).map(id=>({id,bbox:rectangle(id)})).filter(x=>x.bbox);check();
 let reads=0,partial=0;const additions=[],holes=[];
 for(const z of current.missing){const picked=[],rects=[];let total=0;let missing=uncovered(z.bbox,[]);
  const sorted=candidates.filter(s=>s.id!==z.id&&intersection(s.bbox,z.bbox)).sort((a,b)=>area(intersection(b.bbox,z.bbox))-area(intersection(a.bbox,z.bbox))||a.id.localeCompare(b.id));
  for(const src of sorted){if(reads>=500||picked.length>=32)break;if(!missing.some(b=>intersection(b,src.bbox)))continue;check();reads++;const [r]=await load({zones:[src]});check();if(!r||r.zoneId!==src.id)continue;
   try{const v=validateData(r.raw),size=bytes(r.raw);if(!v.roads||!roadInside(v,intersection(z.bbox,src.bbox))||size>MAX_BYTES||total+size>MAX_BYTES)continue;
    combine([...picked,r]);picked.push(r);rects.push(src.bbox);total+=size;missing=uncovered(z.bbox,rects);if(!missing.length)break;
   }catch{/* invalid or incompatible source: leave uncovered rather than invent coverage */}
  }
  if(missing.length){if(picked.length)partial++;holes.push({zoneId:z.id,rectangles:missing});continue;}
  try{const merged=combine(picked),raw=merged.raw;if(!roadInside(merged,z.bbox))throw Error('Sans route');const size=bytes(raw);if(size>MAX_BYTES)throw Error('Budget');const dates=picked.map(r=>r.receivedAt);const receivedAt=dates.every(d=>typeof d==='string'&&Number.isFinite(Date.parse(d)))?dates.sort((a,b)=>Date.parse(a)-Date.parse(b))[0]:null;
   const record={zoneId:z.id,raw,bytes:size,receivedAt,sourceZoneIds:[...new Set(picked.flatMap(r=>r.sourceZoneIds||[r.sourceZoneId||r.zoneId]))],reusedFromZoneIds:picked.map(r=>r.zoneId),localSource:'C68 · union locale ; couverture déclarative non certifiée'};
   mergeMissing(plan,existing,[...additions,record]);additions.push(record);
  }catch{holes.push({zoneId:z.id,rectangles:[z.bbox]});}
 }
 check();const committed=additions.length?await commit(plan,additions):{add:[]};check();const after=await inspectLocal(plan,{load});check();return {exact:first.exact,geographic:first.geographic,union:committed.add.length,added:first.added+committed.add.length,partial,holes:holes.filter(h=>after.missing.some(z=>z.id===h.zoneId)),missing:after.missing,coverage:after.coverage};
}
export async function prepareUnion(plan,{consent=false,download,load=loadZones,keys=listZoneKeys,commit=importLocal,check=()=>{},signal,onLocal=()=>{},onProgress=()=>{},pause=()=>new Promise(r=>setTimeout(r,1500))}={}){
 const guard=()=>{if(signal?.aborted)throw Error('Préparation interrompue ; cartes existantes conservées');check();};
 const local=await reuseUnion(plan,{load,keys,commit,check:guard});onLocal(local);guard();
 if(!local.missing.length||!consent)return {...local,downloaded:0,needsConsent:!!local.missing.length};
 if(typeof download!=='function')throw Error('Téléchargement indisponible');let downloaded=0;
 // A partial zone still needs the entire zone downloaded. No claim of certified sub-zone coverage.
 for(const z of local.missing){guard();const before=await inspectLocal(plan,{load});guard();if(!before.missing.some(x=>x.id===z.id))continue;const r=await download(z,{signal});guard();if(r?.zoneId!==z.id)throw Error('Réponse de zone incohérente');const result=await commit(plan,[{...r,bytes:bytes(r.raw)}]);downloaded+=result.add.length;onProgress(result.coverage);guard();await pause();}
 const final=await inspectLocal(plan,{load});guard();return {...local,coverage:final.coverage,missing:final.missing,holes:local.holes.filter(h=>final.missing.some(z=>z.id===h.zoneId)),downloaded,needsConsent:false};
}
