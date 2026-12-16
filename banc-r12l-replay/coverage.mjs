// R12L : audit géométrique sans création de route, sans export de coordonnées.
import {metres} from '../h5d810/h6g3g6c46-gpx.mjs';
import {prepareTrace} from '../banc-r12a-gps/matching.mjs';
export function inspectCoverage(item){
 const report={schema:'R12L-coverage-v1',status:'invalid-geometry',eligible:false,segments:0,points:0,edges:0,sparseEdges:0,duplicateEdges:0,shortEdges:0,originalModified:false,coordinatesExported:false,routeGuidanceActive:false};
 if(!item||!Array.isArray(item.segments)||!item.segments.every(Array.isArray))return report;
 const pts=item.segments.flat();
 report.segments=item.segments.length;report.points=pts.length;
 if(pts.length<2||pts.length>100000||!pts.every(p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180))return report;
 let lo=90,hi=-90,west=180,east=-180;
 for(const p of pts){lo=Math.min(lo,p.lat);hi=Math.max(hi,p.lat);west=Math.min(west,p.lon);east=Math.max(east,p.lon)}
 const scale=6371000*Math.PI/180,c=Math.cos((lo+hi)/2*Math.PI/180);
 let length=0;
 for(const seg of item.segments)for(let i=1;i<seg.length;i++){
  const a=seg[i-1],b=seg[i],d=Math.hypot((b.lat-a.lat)*scale,(b.lon-a.lon)*scale*c);
  report.edges++;length+=metres(a,b);
  if(d===0)report.duplicateEdges++;else if(d>500)report.sparseEdges++;else report.shortEdges++;
 }
 if(item.type==='itineraire'){report.status='route-only';return report}
 if(item.type!=='trace')return report;
 if(item.segments.length!==1){report.status='multiple-segments';return report}
 if(!Number.isFinite(length)||length<=0)return report;
 if(pts.some(p=>Math.abs(p.lat)>75)||east-west>=180||(hi-lo)*scale>200000||(east-west)*scale*c>200000){report.status='extent-limit';return report}
 if(report.sparseEdges){report.status='sparse-edges';return report}
 if(Math.ceil(length/8)>25000){report.status='replay-limit';return report}
 try{prepareTrace(item)}catch{report.status='model-refused';return report}
 report.status='eligible';report.eligible=true;return report;
}
