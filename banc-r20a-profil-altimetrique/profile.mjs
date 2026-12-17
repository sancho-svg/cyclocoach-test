// Isolated reference-profile experiment. No production authorization, route navigation or cadence target.
// A historical FIT is a candidate geometry, not an independently calibrated elevation source.
import {bandOf} from '../terrain-guide-g9/range.mjs';
const finite=Number.isFinite,rad=Math.PI/180,R=6371000,wrap=x=>((x+180)%360+360)%360-180;
export const metres=(a,b)=>{const p=a.lat*rad,q=b.lat*rad,d=q-p,l=wrap(b.lon-a.lon)*rad;return 2*R*Math.asin(Math.sqrt(Math.min(1,Math.sin(d/2)**2+Math.cos(p)*Math.cos(q)*Math.sin(l/2)**2)));};
function valid(p){return p&&finite(p.lat)&&Math.abs(p.lat)<=90&&finite(p.lon)&&Math.abs(p.lon)<=180&&finite(p.alt);}
// All real profiles are unreviewed at this stage. Only explicitly fictive evidence can exercise the gate.
export function buildProfile(points,{source='historical-fit',syntheticVerticalToleranceM=null}={}){
 if(!Array.isArray(points)||points.length<2||points.length>20000||!['historical-fit','cartographic-unreviewed','synthetic-test'].includes(source))throw Error('Profil invalide ou trop volumineux');
 const tolerance=source==='synthetic-test'&&finite(syntheticVerticalToleranceM)&&syntheticVerticalToleranceM>=0&&syntheticVerticalToleranceM<=10?syntheticVerticalToleranceM:null;
 let current=[],parts=[],segments=[],breaks=0;
 function close(){if(current.length>=2){const id=parts.length;parts.push(current);for(let i=1;i<current.length;i++)segments.push({id,start:current[i-1],end:current[i]});}current=[];}
 for(const node of points){if(!valid(node)){close();breaks++;continue;}const p={lat:node.lat,lon:node.lon,alt:node.alt,s:0};const q=current.at(-1);if(!q){current.push(p);continue;}const dist=metres(q,p);if(node.breakBefore===true||!finite(dist)||dist>40||Math.abs(p.alt-q.alt)>25){close();breaks++;current.push(p);continue;}if(dist<.5)continue;p.s=q.s+dist;current.push(p);}
 close();if(!segments.length)throw Error('Aucun segment utilisable');
 return {source,syntheticVerticalToleranceM:tolerance,parts,segments,breaks,summary:{parts:parts.length,segments:segments.length,lengthM:parts.reduce((s,p)=>s+p.at(-1).s,0),breaks,productionApproved:false}};
}
function projection(f,g){const scale=Math.cos(f.lat*rad);const xy=p=>({x:R*wrap(p.lon-f.lon)*rad*scale,y:R*(p.lat-f.lat)*rad});const a=xy(g.start),b=xy(g.end),dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy;if(den<=0)return null;const ratio=Math.max(0,Math.min(1,-(a.x*dx+a.y*dy)/den));return {part:g.id,s:g.start.s+ratio*(g.end.s-g.start.s),distance:Math.hypot(a.x+ratio*dx,a.y+ratio*dy)};}
// Search only the prepared ordered route, including alternative occurrences to avoid false certainty at crossings/loops.
export function matchPosition(profile,fix){
 if(!fix||!finite(fix.lat)||Math.abs(fix.lat)>90||!finite(fix.lon)||Math.abs(fix.lon)>180||!finite(fix.accuracy)||fix.accuracy<=0||fix.accuracy>8||fix.moving!==true||!finite(fix.speedMps)||fix.speedMps<1.5||fix.speedMps>25)return {kind:'gps-unqualified'};
 const radius=2*fix.accuracy+5;const candidates=profile.segments.map(g=>projection(fix,g)).filter(p=>p&&p.distance<=radius).sort((a,b)=>a.distance-b.distance);if(!candidates.length||candidates[0].distance>fix.accuracy+3)return {kind:'outside-profile'};
 const best=candidates[0];if(candidates.some(p=>p.part!==best.part||Math.abs(p.s-best.s)>Math.max(30,2*radius)))return {kind:'ambiguous-profile'};
 return {kind:'match',part:best.part,s:best.s,distance:best.distance,horizontalMargin:radius};
}
function elevation(nodes,s){if(s<nodes[0].s||s>nodes.at(-1).s)return null;let l=0,h=nodes.length-1;while(h-l>1){let i=(l+h)>>1;if(nodes[i].s<=s)l=i;else h=i;}const a=nodes[l],b=nodes[h];return a.alt+(b.alt-a.alt)*(s-a.s)/(b.s-a.s);}
function envelope(nodes,s,margin,width,tolerance){const half=width/2,lo=s-margin,hi=s+margin;if(lo-half<0||hi+half>nodes.at(-1).s)return null;const knots=[lo,hi,s];for(const p of nodes)for(const centre of [p.s-half,p.s+half])if(centre>lo&&centre<hi)knots.push(centre);const grades=knots.map(x=>100*(elevation(nodes,x+half)-elevation(nodes,x-half))/width);if(grades.some(x=>!finite(x)||Math.abs(x)>25))return null;const pad=tolerance===null?null:200*tolerance/width;return {mean:100*(elevation(nodes,s+half)-elevation(nodes,s-half))/width,low:pad===null?null:Math.min(...grades)-pad,high:pad===null?null:Math.max(...grades)+pad};}
export function referenceGrade(profile,match){
 const no=reason=>({reason,short:null,long:null,syntheticBand:null,qualified:false,productionApproved:false,target:null});if(match?.kind!=='match'||!Number.isInteger(match.part)||!profile.parts[match.part]||!finite(match.s)||!finite(match.horizontalMargin)||match.horizontalMargin<0)return no('no-match');
 const nodes=profile.parts[match.part],v=profile.syntheticVerticalToleranceM,a=envelope(nodes,match.s,match.horizontalMargin,40,v),b=envelope(nodes,match.s,match.horizontalMargin,100,v);if(!a||!b)return no('insufficient-profile-coverage');
 const result={reason:'unreviewed-reference',short:a,long:b,syntheticBand:null,qualified:false,productionApproved:false,target:null};if(profile.source!=='synthetic-test'||v===null)return result;
 const all=[a.low,a.high,b.low,b.high].map(bandOf);if(Math.abs(a.mean-b.mean)>2||all[0]===null||all.some(x=>x!==all[0]))return {...result,reason:'uncertain-gradient-class'};
 return {...result,reason:'synthetic-consistent-class',syntheticBand:all[0]};
}
export class OrderedProfileMatch{
 constructor(profile){this.profile=profile;this.reset();}
 reset(){this.last=null;this.count=0;}
 observe(fix){const m=matchPosition(this.profile,fix);if(m.kind!=='match'||!finite(fix?.t)||fix.t<0){this.reset();return {reason:m.kind==='match'?'timestamp-invalid':m.kind,match:null,grade:null};}
 const prev=this.last,delta=prev?fix.t-prev.t:0,step=prev?m.s-prev.s:0;const good=prev&&m.part===prev.part&&delta>0&&delta<=4000&&step>.25&&step<=Math.min(100,25*delta/1000+15);this.count=good?this.count+1:1;this.last={...m,t:fix.t};if(this.count<3)return {reason:'awaiting-forward-continuity',match:null,grade:null};return {reason:'ordered-match',match:m,grade:referenceGrade(this.profile,m)};}
}
