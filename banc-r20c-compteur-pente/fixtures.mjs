// Synthetic profile of increasing then decreasing slopes, not a real ride.
const M=111194.92664455874;
export const gradeAt=d=>d<180?0:d<360?5:d<540?-4:1;
const height=d=>100+Math.max(0,Math.min(d-180,180))*.05-Math.max(0,Math.min(d-360,180))*.04+Math.max(0,d-540)*.01;
export const point=d=>({lat:2+d/M,lon:2,alt:height(d)});
export const profile=Array.from({length:161},(_,i)=>point(i*5));
export const fix=(d,t=d*200,extra={})=>({...point(d),t,moving:true,accuracy:2,speedMps:5,distanceM:d,altitude:height(d),verticalAccuracy:null,distanceQualified:true,...extra});
export const cadence=Object.freeze({value:94,fresh:true,safe:true});
export const simulated=()=>({mode:'simulation',source:'synthetic-test',points:profile,syntheticVerticalToleranceM:.05});
