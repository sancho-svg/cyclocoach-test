// R13A: local GPX presentation with actual course, independent passive matching.
import {prepareRoadLayer} from '../banc-r13d-fond-local/road-layer.mjs';
import {makeCamera} from '../banc-r12z-camera/camera.mjs';
import {createCourseFallback} from '../banc-r13l-cap-secours/fallback.mjs';
import {prepareTrace,createMatcher} from '../banc-r12n-recovery/matching.mjs';
const R=6371000*Math.PI/180,CELL=250,MAX_POINTS=100000;
const finite=Number.isFinite,valid=p=>p&&finite(p.lat)&&finite(p.lon)&&Math.abs(p.lat)<=75&&Math.abs(p.lon)<=180;
const key=(x,y)=>x+':'+y;
export function prepareView(item){
 if(item?.type!=='trace'||!Array.isArray(item.segments)||!item.segments.length||!item.segments.every(Array.isArray))throw Error('trace-required');
 const pts=item.segments.flat();
 if(pts.length<2||pts.length>MAX_POINTS||!pts.every(valid))throw Error('invalid-trace');
 let lo=90,hi=-90,w=180,e=-180;
 for(const p of pts){lo=Math.min(lo,p.lat);hi=Math.max(hi,p.lat);w=Math.min(w,p.lon);e=Math.max(e,p.lon)}
 const c=Math.cos((lo+hi)/2*Math.PI/180),xy=p=>({x:(p.lon-w)*R*c,y:(p.lat-lo)*R});
 if(e-w>=180||(e-w)*R*c>200000||(hi-lo)*R>200000)throw Error('extent-limit');
 const edges=[],grid=new Map();let gaps=0,entries=0;
 for(const seg of item.segments)for(let i=1;i<seg.length;i++){
  const a=xy(seg[i-1]),b=xy(seg[i]),d=Math.hypot(a.x-b.x,a.y-b.y);
  if(!d)continue;if(d>500){gaps++;continue}
  const index=edges.length;edges.push({a,b});
  for(let x=Math.floor(Math.min(a.x,b.x)/CELL);x<=Math.floor(Math.max(a.x,b.x)/CELL);x++)for(let y=Math.floor(Math.min(a.y,b.y)/CELL);y<=Math.floor(Math.max(a.y,b.y)/CELL);y++){
   if(++entries>1000000)throw Error('index-limit');
   const k=key(x,y);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(index);
  }
 }
 let matcher=null;try{matcher=createMatcher(prepareTrace(item))}catch{}
 return {gaps,segments:item.segments.length,edgeCount:edges.length,xy,matcher,query(p,radius){
  if(radius>20000)return null;
  const ids=new Set();
  for(let x=Math.floor((p.x-radius)/CELL);x<=Math.floor((p.x+radius)/CELL);x++)for(let y=Math.floor((p.y-radius)/CELL);y<=Math.floor((p.y+radius)/CELL);y++)for(const i of grid.get(key(x,y))??[]){ids.add(i);if(ids.size>20000)return null}
  return [...ids].sort((a,b)=>a-b).map(i=>edges[i]);
 }};
}
export function createLocalNavigation(item,elements=null){
 const view=prepareView(item),course=createCourseFallback(),roads=prepareRoadLayer(elements,view.xy);
 let position=null,lastTime=null,lastFix=null,heading=course.tick(0),matching={kind:'unavailable'};
 const stats={received:0,positionAccepted:0,positionRejected:0,courseAccepted:0,courseHeld:0,courseNative:0,courseEstimated:0};
 function lose(now){position=null;heading=course.update(null,now);matching=view.matcher?.gap()??{kind:'unavailable'}}
 function update(p,now){
  stats.received++;const c=p?.coords,t=p?.timestamp,f={lat:c?.latitude,lon:c?.longitude,t,accuracy:c?.accuracy,speed:c?.speed};
  if(!valid(f)||!finite(now)||!Number.isSafeInteger(t)||now-t<0||now-t>=4000||!finite(f.accuracy)||f.accuracy<=0||f.accuracy>20||lastTime!==null&&t<=lastTime){stats.positionRejected++;lose(now);return}
  lastTime=t;
  if(lastFix&&t-lastFix.t<=4000){
   const a=view.xy(lastFix),b=view.xy(f),limit=25*(t-lastFix.t)/1000+lastFix.accuracy+f.accuracy;
   if(Math.hypot(a.x-b.x,a.y-b.y)>limit){stats.positionRejected++;lose(now);return}
  }
  position=lastFix=f;stats.positionAccepted++;
  heading=course.update(p,now);stats[heading.current?'courseAccepted':'courseHeld']++;if(heading.current)stats[heading.source==='native'?'courseNative':'courseEstimated']++;
  matching=view.matcher?.observe(f,now)??{kind:'unavailable'};
 }
 function tick(now){if(position&&(!finite(now)||now-position.t>=4000||now<position.t))lose(now);else heading=course.tick(now)}
 function frame({width,height,pixelsPerMetre}){
  if(!position||heading.cap===null)return {status:!position?'no-position':'no-course',lines:[],arrow:null,matchKind:matching.kind};
  if(![width,height,pixelsPerMetre].every(x=>finite(x)&&x>0)||width>4096||height>4096||pixelsPerMetre<.05||pixelsPerMetre>20)return {status:'invalid-view',lines:[],arrow:null,matchKind:matching.kind};
  const camera=makeCamera({cap:heading.cap,width,height,pixelsPerMetre}),p=view.xy(position);
  const radius=Math.hypot(width,height)/pixelsPerMetre,edges=view.query(p,radius);
  if(edges===null)return {status:'view-budget',lines:[],arrow:null,matchKind:matching.kind};
  const project=({a,b})=>[camera.project(a.x-p.x,a.y-p.y),camera.project(b.x-p.x,b.y-p.y)],lines=edges.map(project),nearby=roads?.query(p,radius)??null,roadLines=nearby?.map(project)??[];
  return {status:heading.current?'current':'held',courseSource:heading.source,lastCourseSource:heading.lastSource,lines,roadLines,roadStatus:!roads?'none':nearby===null?'budget':nearby.length?'visible':'no-nearby-data',arrow:{...camera.anchor,rotation:0,current:heading.current},matchKind:matching.kind,omittedGaps:view.gaps};
 }
 return {update,tick,frame,summary:()=>({...stats,courseDiagnostic:course.summary(),roadEdges:roads?.edgeCount??0,traceEdges:view.edgeCount,traceGaps:view.gaps,traceSegments:view.segments,matchingAvailable:!!view.matcher,coordinatesExported:false,routeGuidanceActive:false,recalculationActive:false,originalModified:false})};
}
