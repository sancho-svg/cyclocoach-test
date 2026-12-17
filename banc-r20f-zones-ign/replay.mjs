// Retrospective geometry comparisons only. FIT provides the comparison heights.
// No actual GPS accuracy is inferred. No guidance, target or coordinates in the output.
import {forward} from '../banc-r20e-axes-routiers/lambert93.mjs';
import {buildProfile,referenceGrade} from '../banc-r20a-profil-altimetrique/profile.mjs';
import {bandOf} from '../terrain-guide-g9/range.mjs';
import {prepareZones} from './pages.mjs';
import {bindRoadCandidates} from '../banc-r20e-axes-routiers/graph-link.mjs';
const finite=Number.isFinite;
const xy=p=>{try{return forward(p.lat,p.lon)}catch{return null}};
const inside=([x,y],b)=>x>=b[0]&&y>=b[1]&&x<b[2]&&y<b[3];
function index(chains){
 const map=new Map(),cell=40;let entries=0;
 for(const c of chains){
  const profile=buildProfile(c.points,{source:'cartographic-unreviewed'});
  if(profile.parts.length!==1||profile.breaks)continue;
  const nodes=profile.parts[0];
  for(let i=1;i<nodes.length;i++){
   const [x,y]=xy(nodes[i-1]),[X,Y]=xy(nodes[i]),dx=X-x,dy=Y-y,len=Math.hypot(dx,dy);
   if(len<.1)continue;
   const s={x,y,dx,dy,len,profile,c,start:nodes[i-1].s,end:nodes[i].s};
   for(let a=Math.floor((Math.min(x,X)-8)/cell);a<=Math.floor((Math.max(x,X)+8)/cell);a++)
    for(let b=Math.floor((Math.min(y,Y)-8)/cell);b<=Math.floor((Math.max(y,Y)+8)/cell);b++){
     if(++entries>1000000)throw Error('replay-index-limit');
     const k=a+','+b;if(!map.has(k))map.set(k,[]);map.get(k).push(s);
    }
  }
 }
 return ([x,y])=>map.get(Math.floor(x/cell)+','+Math.floor(y/cell))??[];
}
function match(segments,[x,y],vx,vy,radius){
 const speed=Math.hypot(vx,vy),hits=[];
 if(speed<3)return null;
 for(const seg of segments){
  const {dx,dy,len}=seg;
  if((dx*vx+dy*vy)/(len*speed)<Math.cos(Math.PI/5))continue;
  const t=((x-seg.x)*dx+(y-seg.y)*dy)/(len*len);
  if(t<0||t>1)continue;
  const d=Math.hypot(x-seg.x-t*dx,y-seg.y-t*dy);
  if(d<=radius)hits.push({d,s:seg.start+(seg.end-seg.start)*t,c:seg.c,profile:seg.profile});
 }
 hits.sort((a,b)=>a.d-b.d);const first=hits[0];if(!first)return null;
 if(hits.some(h=>h.c!==first.c||Math.abs(h.s-first.s)>12))return {ambiguous:true};
 return first;
}
function step(p,q){
 if(!p||!q||![p.time,q.time,p.distance,q.distance].every(finite))return false;
 const dt=q.time-p.time,dd=q.distance-p.distance;
 return dt>0&&dt<=4&&dd>0&&dd>=1.5*dt&&dd<=25*dt;
}
function fitAltitude(rows,i,delta){
 const sign=Math.sign(delta),goal=rows[i].distance+delta;
 for(let j=i+sign;j>=0&&j<rows.length;j+=sign){
  const a=rows[j-sign],b=rows[j];if(!xy(a)||!xy(b)||!step(sign>0?a:b,sign>0?b:a)||!finite(a.alt)||!finite(b.alt))return null;
  if((b.distance-goal)*sign>=0)return a.alt+(b.alt-a.alt)*(goal-a.distance)/(b.distance-a.distance);
 }
 return null;
}
function fitGrade(rows,i,width){
 const a=fitAltitude(rows,i,-width/2),b=fitAltitude(rows,i,width/2);
 if(!finite(a)||!finite(b))return null;
 const v=100*(b-a)/width;return Math.abs(v)<=25?v:null;
}
function stats(pairs){
 const errors=pairs.map(([a,b])=>Math.abs(a-b)).sort((a,b)=>a-b),n=errors.length;
 return {comparisons:n,medianAbsolutePoints:n?(errors[(n-1)>>1]+errors[n>>1])/2:null,p90AbsolutePoints:n?errors[Math.ceil(n*.9)-1]:null,sameBand:pairs.filter(([a,b])=>bandOf(a)===bandOf(b)).length};
}
export function replay(zones,rows,radius=6){
 if(!Array.isArray(zones)||!zones.length||zones.length>64||!Array.isArray(rows)||rows.length>100000||![4,6,8].includes(radius))throw Error('replay-input');
 const grids=zones.map(z=>index(z.chains)),positions=rows.map(p=>xy(p));
 let previous=null,oldZone=null,streak=0,insideCount=0,ambiguous=0,unique=0,continuous=0,local=0,bothBands=0;
 const small=[],long=[],segments=new Set();
 for(let i=0;i<rows.length;i++){
  const p=positions[i],z=p?zones.findIndex(z=>inside(p,z.core)):-1;
  if(z!==-1)insideCount++;
  const prev=positions[i-2];
  if(z===-1||!prev||!positions[i-1]||!step(rows[i-2],rows[i-1])||!step(rows[i-1],rows[i])){previous=null;streak=0;continue;}
  const hit=match(grids[z](p),p,p[0]-prev[0],p[1]-prev[1],radius);
  if(!hit||hit.ambiguous){if(hit)ambiguous++;previous=null;streak=0;continue;}
  unique++;
  const ds=previous?hit.s-previous.s:0,dd=rows[i].distance-rows[i-1].distance;
  streak=previous&&z===oldZone&&hit.c===previous.c&&ds>.25&&Math.abs(ds-dd)<=Math.max(4,.6*dd)?streak+1:1;
  previous=hit;oldZone=z;
  if(streak<3)continue;
  continuous++;
  const g=referenceGrade(hit.profile,{kind:'match',part:0,s:hit.s,horizontalMargin:radius});
  if(!g.short||!g.long)continue;
  if(g.qualified||g.target!==null||g.productionApproved)throw Error('forbidden-promotion');
  local++;
  const a=fitGrade(rows,i,40),b=fitGrade(rows,i,100);
  if(!finite(a)||!finite(b))continue;
  segments.add(hit.c.axisId);
  small.push([g.short.mean,a]);long.push([g.long.mean,b]);
  if(new Set([a,b,g.short.mean,g.long.mean].map(bandOf)).size===1)bothBands++;
 }
 return {records:rows.length,projectable:positions.filter(Boolean).length,inside:insideCount,radiusMetres:radius,ambiguous,unique,continuous,local,distinctComparedAxes:segments.size,window40:stats(small),window100:stats(long),bothBands,accuracyAssumedForExperiment:true,qualified:false,target:null,productionApproved:false};
}
export async function auditBatch(pages,packs,rows,opts={}){
 const batch=await prepareZones(pages,opts),zones=[];
 for(const z of batch.zones){
  const r=await bindRoadCandidates(z.raw,z.manifest,packs);
  zones.push({core:z.core,chains:r.chains});
 }
 return {batch:batch.summary,scenarios:[4,6,8].map(radius=>replay(zones,rows,radius))};
}
