// R13U — historical junction analyzer on R12N's exact distance basis.
// Only simulated, explicitly complete fixture maps. A filtered display cache
// never authorizes maneuvers or proves that no junction exists.
import {prepareTrace} from '../banc-r12n-recovery/matching.mjs';
import {DISTANCE_BASIS} from '../banc-r13p-profil-ascension/profile.mjs';
import {analyzeJunctions,junctionAlert} from '../h5d810/h6g3g6c45-manoeuvres.mjs';
import {inspectPackage} from '../banc-r12r-audit/map-cache.mjs';
const R=6371000,rad=Math.PI/180,finite=Number.isFinite;
export function commonRoadModel(item){
 const model=prepareTrace(item),pts=item.segments[0];
 if(pts.length>10000)throw Error('analysis-budget');
 let lo=90,hi=-90,w=180,e=-180;
 for(const p of pts){lo=Math.min(lo,p.lat);hi=Math.max(hi,p.lat);w=Math.min(w,p.lon);e=Math.max(e,p.lon)}
 const origin={lat:(lo+hi)/2,lon:(w+e)/2},scale=R*rad,c=Math.cos(origin.lat*rad);
 const xy=p=>[(p.lon-origin.lon)*scale*c,-(p.lat-origin.lat)*scale];
 let total=0;const edges=[];
 for(let i=1;i<pts.length;i++){
  const a=xy(pts[i-1]),b=xy(pts[i]),d=Math.hypot(b[0]-a[0],b[1]-a[1]);if(!d)continue;
  const k0=total/1000;total+=d;edges.push({a,b,k0,k1:total/1000});
 }
 if(Math.abs(total-model.approximateLengthM)>1e-6)throw Error('distance-reference-mismatch');
 return {origin,edges,km:total/1000};
}
const knownRoads=new Set(['primary','secondary','tertiary','unclassified','residential','living_street','service','cycleway','primary_link','secondary_link','tertiary_link']);
function admissible(t){
 return knownRoads.has(t?.highway)&&!Object.keys(t).some(k=>k.endsWith(':conditional')||k==='construction'||k==='barrier')&&
 [undefined,'yes','permissive','designated'].includes(t.access)&&[undefined,'yes','permissive','designated'].includes(t.bicycle)&&
 [undefined,'yes','1','true','no','-1'].includes(t.oneway)&&[undefined,'yes','1','true','no','-1'].includes(t['oneway:bicycle'])&&
 [undefined,'yes'].includes(t.vehicle)&&[undefined,'yes','no'].includes(t.motor_vehicle)&&[undefined,'roundabout'].includes(t.junction);
}
export function prepareRoadShadow(item,{mode,routeRevision,scope,elements}={}){
 if(mode!=='simulation'||typeof routeRevision!=='string'||!routeRevision||routeRevision.length>80)throw Error('simulation-reference-required');
 const m=commonRoadModel(item);
 let plan=null,reason='map-scope-unqualified';
 if(scope==='fixture-all-highways'){
  try{
   const s=inspectPackage(elements);
   if(s.missingNodeReferences||!s.wayNodeReferences||s.wayNodeReferences>50000)throw Error('map-incomplete');
   if(elements.some(e=>e.type==='relation'||e.type==='node'&&(e.tags?.barrier||e.tags?.access||e.tags?.bicycle||e.tags?.vehicle)))throw Error('restriction-or-barrier');
   const nodes=new Map(elements.filter(e=>e.type==='node').map(n=>[n.id,n]));
   const ways=elements.filter(e=>e.type==='way');
   if(ways.some(w=>!admissible(w.tags)||w.nodes.length<2))throw Error('road-unqualified');
   const rings=ways.filter(w=>w.tags?.junction==='roundabout');
   if(rings.reduce((n,w)=>n+w.nodes.length,0)*m.edges.length>1000000)throw Error('analysis-budget');
   const raw={elements:ways.map(w=>({...w,geometry:w.nodes.map(id=>({lat:nodes.get(id).lat,lon:nodes.get(id).lon}))}))};
   const p=analyzeJunctions(m,raw);
   if(p.state!=='analyse_locale')throw Error('analysis-incomplete');
   if(p.ambiguous||p.roundaboutsRejected)throw Error('ambiguous-junction');
   plan=p;reason='positive-candidates-only';
  }catch(e){reason=['map-incomplete','restriction-or-barrier','road-unqualified','analysis-budget','analysis-incomplete','ambiguous-junction'].includes(e?.message)?e.message:'map-invalid'}
 }
 function assess(progress,now){
  const base={routeRevision,distanceBasis:DISTANCE_BASIS,at:now,qualified:false,state:'unknown',candidate:null};
  if(!plan||progress?.simulation!==true||progress.routeRevision!==routeRevision||progress.distanceBasis!==DISTANCE_BASIS||progress.direction!=='forward'||progress.reliable!==true||!finite(now)||!finite(progress.at)||now<progress.at||now-progress.at>=4000||!finite(progress.alongM)||progress.alongM<0||progress.alongM>m.km*1000||!finite(progress.uncertaintyM)||progress.uncertaintyM<=0||progress.uncertaintyM>25)return base;
  const x=progress.alongM,u=progress.uncertaintyM;
  const event=plan.events.find(e=>x+u>=e.km*1000-150&&x-u<=(e.endKm??e.km)*1000+30);
  if(!event)return base;
  const hold={...base,qualified:true,state:'hold'};
  const d=event.km*1000-x;
  if(d-u<0||d+u>150||d-u<=25&&d+u>25)return hold;
  const a=junctionAlert(plan,{etat:'roule',km:x/1000},new Set());
  const stage=d+u<=25?'imminente':'approche';
  if(!a||a.id!==event.id+'-'+stage)return hold;
  return {...hold,candidate:{type:'navigation',origin:'C45-local-road-nodes-simulation',routeRevision,eventId:a.id,text:a.text,distanceM:d,stage}};
 }
 return {assess,summary:()=>({reason,distanceBasis:DISTANCE_BASIS,lengthM:m.km*1000,events:plan?.events.length??0,simulation:true,clearanceProven:false,routeGuidanceActive:false,coordinatesExported:false})};
}
