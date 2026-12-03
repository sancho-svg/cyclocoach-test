// C70: local PBF fragments, one extraction for all unique holes, no network.
import {reuseTargeted,uncovered,intersection} from './h6g3g6c69-geo.mjs';
import {rectangle,listZoneKeys} from './h6g3g6c67-geo.mjs';
import {inspectLocal} from './h6g3g6c66-reuse.mjs';
import {loadZones,combine,validateData,MAX_BYTES} from './h6g3g6c44-map.mjs';
import {importLocal,mergeMissing} from './h6g3g6c64-pack.mjs';
const bytes=raw=>new TextEncoder().encode(JSON.stringify(raw)).length;
export function fragmentPlan(plan,local){const jobs=local.missing.map(z=>({z,ids:local.partialSources.find(x=>x.zoneId===z.id)?.ids||[],holes:local.holes.find(x=>x.zoneId===z.id)?.rectangles||[z.bbox]}));const unique=new Map();for(const {z,ids,holes} of jobs){if(JSON.stringify(uncovered(z.bbox,ids.map(rectangle)))!==JSON.stringify(holes))throw Error('Couverture locale incohérente');for(const bbox of holes)unique.set(bbox.join(','),{id:bbox.join(','),bbox});}if(unique.size>100)throw Error('Plus de 100 rectangles à extraire : fractionner le plan.');return {jobs,fragments:{...plan,zones:[...unique.values()]}};}
export async function prepareLocalTargeted(plan,{load=loadZones,keys=listZoneKeys,commit=importLocal,extract,check=()=>{},onPlan=()=>{}}={}){
 check();const local=await reuseTargeted(plan,{load,keys,commit,check});check();if(!local.missing.length)return {...local,extracted:0,targeted:0,rectangles:0,reused:true};
 const {jobs,fragments}=fragmentPlan(plan,local);onPlan({missing:local.missing.length,rectangles:fragments.zones.length,partial:local.partial});check();if(typeof extract!=='function')throw Error('Choisir un fichier PBF pour les rectangles manquants.');
 const incoming=await extract(fragments);check();const expected=new Set(fragments.zones.map(z=>z.id)),byId=new Map();let total=0;
 if(!Array.isArray(incoming?.records)||typeof incoming.declaredBounds!=='boolean')throw Error('Extraction PBF incohérente');
 for(const r of incoming.records){if(!expected.delete(r.zoneId))throw Error('Fragment PBF inattendu ou dupliqué');validateData(r.raw);const n=bytes(r.raw);if(r.bytes!==n)throw Error('Taille de fragment incohérente');total+=n;if(total>MAX_BYTES)throw Error('Budget fragments dépassé');byId.set(r.zoneId,r);}
 if(expected.size)throw Error('Extraction PBF incomplète ; aucune nouvelle zone enregistrée');
 const pending=[];let targeted=0;
 for(const {z,ids,holes} of jobs){check();const source=[];let size=0;for(const id of ids){const bbox=rectangle(id);if(!bbox||!intersection(bbox,z.bbox))throw Error('Source incohérente');const [r]=await load({zones:[{id,bbox}]});check();if(!r||r.zoneId!==id||!validateData(r.raw).roads)throw Error('Source locale indisponible');source.push(r);size+=bytes(r.raw);}
 const fresh=holes.map(b=>byId.get(b.join(',')));if(fresh.some(r=>!r)||uncovered(z.bbox,[...ids.map(rectangle),...holes]).length)throw Error('Couverture incomplète');size+=fresh.reduce((n,r)=>n+r.bytes,0);if(size>MAX_BYTES)throw Error('Budget fusion dépassé');const all=[...source,...fresh],m=combine(all),n=bytes(m.raw);if(!m.roads||n>MAX_BYTES||![...m.ways.values()].some(w=>w.tags?.highway&&w.nodes.some(id=>{const p=m.nodes.get(id),b=z.bbox;return p&&p.lat>=b[0]&&p.lat<=b[2]&&p.lon>=b[1]&&p.lon<=b[3];})))throw Error('Zone complète sans route vérifiable');
 pending.push({zoneId:z.id,raw:m.raw,bytes:n,receivedAt:null,sourceZoneIds:[...new Set(all.flatMap(r=>r.sourceZoneIds||[r.sourceZoneId||r.zoneId]))],reusedFromZoneIds:ids,extractedRectangles:holes,localSource:'C70 · complément PBF local ; '+(incoming.declaredBounds?'rectangle déclaré':'couverture déclarative non certifiée')});if(ids.length)targeted++;
 }
 check();const prior=await load(plan);check();mergeMissing(plan,prior,pending);const result=await commit(plan,pending);const after=await inspectLocal(plan,{load});return {...local,coverage:after.coverage,missing:after.missing,extracted:result.add.length,targeted:result.add.filter(r=>r.reusedFromZoneIds.length).length,rectangles:fragments.zones.length,reused:false,declaredBounds:incoming.declaredBounds};
}
