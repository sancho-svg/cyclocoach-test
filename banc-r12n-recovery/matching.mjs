// R12N: experimental local reacquisition after ambiguity; continuity across reset is not established.
const R=6371000,rad=Math.PI/180,CELL=100,MAX_SEGMENT=500,MAX_EXTENT=200000,MAX_POINTS=100000;
const ck=(ok,msg)=>{if(!ok)throw Error(msg)};
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const coord=p=>p&&finite(p.lat)&&finite(p.lon)&&Math.abs(p.lat)<=75&&Math.abs(p.lon)<=180;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const key=(x,y)=>x+':'+y;
const models=new WeakSet();
export function prepareTrace(item){
 ck(item?.type==='trace'&&Array.isArray(item.segments)&&item.segments.length===1,'Une seule trace continue requise ; pas de raccord inventé');
 const pts=item.segments[0];ck(Array.isArray(pts)&&pts.length>=2&&pts.length<=MAX_POINTS&&pts.every(coord),'Coordonnées non admissibles');
 let loLat=90,hiLat=-90,loLon=180,hiLon=-180;
 for(const p of pts){loLat=Math.min(loLat,p.lat);hiLat=Math.max(hiLat,p.lat);loLon=Math.min(loLon,p.lon);hiLon=Math.max(hiLon,p.lon)}
 ck(hiLon-loLon<180,'Franchissement du méridien non pris en charge');
 const lat0=(loLat+hiLat)/2,lon0=(loLon+hiLon)/2,scale=R*rad,c=Math.cos(lat0*rad);
 const xy=p=>({x:(p.lon-lon0)*scale*c,y:(p.lat-lat0)*scale});
 ck((hiLat-loLat)*scale<=MAX_EXTENT&&(hiLon-loLon)*scale*c<=MAX_EXTENT,'Zone trop étendue pour ce prototype');
 const segs=[],grid=new Map();let total=0,entries=0;
 for(let i=1;i<pts.length;i++){
  const a=xy(pts[i-1]),b=xy(pts[i]),len=dist(a,b);if(len===0)continue;
  ck(len<=MAX_SEGMENT,'Espacement GPX trop grand ; aucun raccord supposé');
  const s={a,b,len,start:total,index:i-1};total+=len;const id=segs.length;segs.push(s);
  for(let x=Math.floor(Math.min(a.x,b.x)/CELL);x<=Math.floor(Math.max(a.x,b.x)/CELL);x++)for(let y=Math.floor(Math.min(a.y,b.y)/CELL);y<=Math.floor(Math.max(a.y,b.y)/CELL);y++){
   ck(++entries<=1000000,'Index trop volumineux');const k=key(x,y);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(id)
  }
 }
 ck(segs.length>0&&total>0,'Trace sans déplacement');
 // Private closure prevents accidental modification of the index and original GPX.
 const model=Object.freeze({segments:segs.length,approximateLengthM:total,projection:'local-equirectangular',navigationValidated:false,
  candidates(f){
   const p=xy(f),radius=Math.min(35,f.accuracy+12),ids=new Set();
   for(let x=Math.floor((p.x-radius)/CELL);x<=Math.floor((p.x+radius)/CELL);x++)for(let y=Math.floor((p.y-radius)/CELL);y<=Math.floor((p.y+radius)/CELL);y++)for(const id of grid.get(key(x,y))??[])ids.add(id);
   const out=[];for(const id of ids){const s=segs[id],dx=s.b.x-s.a.x,dy=s.b.y-s.a.y,t=Math.max(0,Math.min(1,((p.x-s.a.x)*dx+(p.y-s.a.y)*dy)/(s.len*s.len))),d=dist(p,{x:s.a.x+t*dx,y:s.a.y+t*dy});if(d<=radius)out.push({along:s.start+t*s.len,distance:d,index:s.index})}
   return out.sort((a,b)=>a.distance-b.distance||a.along-b.along);
  }});
 models.add(model);return model;
}
const status=(kind,extra={})=>({kind,...extra,routeGuidanceActive:false,recalculationActive:false,positionProven:false});
export function createMatcher(model){
 ck(models.has(model),'Trace non préparée');
 let lastTime=null,lastFix=null,pending=null,anchor=null,count=0,seenTime=null,continuous=false,armed=false,reviews=[];
 const disarm=()=>{armed=false;reviews=[]};
 const counts={accepted:0,rejected:0,ambiguous:0,offTrace:0,confirmed:0,review:0,localReacquisitions:0};
 const reset=()=>{lastTime=null;lastFix=null;pending=null;count=0;continuous=false;disarm()};
 const emit=(kind,x)=>status(kind,x);
 function observe(f,wall){
  if(!coord(f)||!finite(wall)||!Number.isSafeInteger(f.t)||wall-f.t<0||wall-f.t>4000||!finite(f.accuracy)||f.accuracy<=0||f.accuracy>15||seenTime!==null&&f.t<=seenTime){counts.rejected++;reset();return emit('invalid-fix')}
  seenTime=f.t;const dt=lastTime===null?null:(f.t-lastTime)/1000;
  if(dt!==null&&dt>4)reset();
  if(lastFix){
   const dy=(f.lat-lastFix.lat)*R*rad,dx=(f.lon-lastFix.lon)*R*rad*Math.cos((f.lat+lastFix.lat)*rad/2);
   if(Math.hypot(dx,dy)>25*dt+f.accuracy+lastFix.accuracy){counts.rejected++;reset();return emit('gps-jump')}
  }
  counts.accepted++;lastTime=f.t;lastFix={...f};
  const list=model.candidates(f),best=list[0];
  if(!best){counts.offTrace++;pending=null;count=0;continuous=false;disarm();return emit('off-trace')}
  // Never resolve a crossing, a parallel branch or a return on overlapping geometry by nearest point alone.
  if(list.some(x=>Math.abs(x.along-best.along)>35&&x.distance<=best.distance+Math.max(8,f.accuracy))){counts.ambiguous++;pending=null;count=0;armed=continuous&&anchor!==null;reviews=[];return emit('ambiguous')}
  const bound=dt!==null&&dt<=4?Math.min(120,25*dt+2*f.accuracy):35;
  if(anchor!==null&&Math.abs(best.along-anchor)>bound){
   counts.review++;pending=null;count=0;
   if(armed&&finite(f.speed)&&f.speed>=1.5&&f.speed<=25){
    if(reviews.length&&(Math.abs(best.along-reviews.at(-1).along)>bound||f.t-reviews.at(-1).t>4000))reviews=[];
    reviews.push({along:best.along,t:f.t});reviews=reviews.slice(-5);
    const delta=reviews.at(-1).along-reviews[0].along;
    if(reviews.length===5&&f.t-reviews[0].t>=4000&&f.t-reviews[0].t<=15000&&Math.abs(delta)>=20&&reviews.slice(1).every((p,i)=>(p.along-reviews[i].along)*delta>0)){
     anchor=null;continuous=false;disarm();counts.localReacquisitions++;
     return emit('rejoin-review',{localReacquisitionReset:true,continuityProven:false});
    }
   }else{continuous=false;disarm()}
   return emit('rejoin-review')
  }
  if(pending!==null&&Math.abs(best.along-pending)>bound){counts.review++;pending=null;count=0;continuous=false;disarm();return emit('progress-review')}
  reviews=[];pending=best.along;count++;
  // Update anchor on continuous, unique observations only. Do not output an invented position during reacquisition.
  if(count<3&&anchor===null)return emit('acquiring',{consistentFixes:count});
  if(count<3)return emit('reacquiring',{consistentFixes:count});
  anchor=best.along;continuous=true;disarm();counts.confirmed++;return emit('matched-shadow',{approximateAlongM:anchor,approximateRemainingM:Math.max(0,model.approximateLengthM-anchor),approximateCrossTrackM:best.distance});
 }
 return Object.freeze({observe,gap(){reset();return emit('no-fix')},summary(){return {schema:'R12A-shadow-summary-v1',...counts,coordinatesExported:false,routeGuidanceActive:false,recalculationActive:false,positionProven:false}}});
}
