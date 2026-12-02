import {metres} from './h6g3g6c41-gpx.mjs';
export const BANDS=['Descente','0 %','1–2 %','3–4 %','5–6 %','7–8 %','9–10 %','11 % et +','Inconnue'];
export const SETTINGS=Object.freeze({windowM:50,minWindowM:20,maxEdgeM:200,deadbandM:3,minClimbM:300,minClimbGainM:20,steepGrade:8.5,minSteepM:50});
export function band(g){if(!Number.isFinite(g))return 8;return g<-.5?0:g<.5?1:g<2.5?2:g<4.5?3:g<6.5?4:g<8.5?5:g<10.5?6:7;}
// Elevation extrema hysteresis: reversals smaller than 3 m are ignored.
function gainLoss(z,threshold){let anchor=z[0],extreme=anchor,trend=0,gain=0,loss=0;for(const v of z.slice(1)){if(!trend){if(v-anchor>=threshold){trend=1;extreme=v;}else if(anchor-v>=threshold){trend=-1;extreme=v;}}else if(trend===1){if(v>extreme)extreme=v;else if(extreme-v>=threshold){gain+=extreme-anchor;anchor=extreme;extreme=v;trend=-1;}}else{if(v<extreme)extreme=v;else if(v-extreme>=threshold){loss+=anchor-extreme;anchor=extreme;extreme=v;trend=1;}}}if(trend===1)gain+=extreme-anchor;if(trend===-1)loss+=anchor-extreme;return {gain,loss};}
export function analyzeRelief(item){
 const s=SETTINGS, bins=BANDS.map(label=>({label,distanceM:0,gainM:0,lossM:0,percent:0})), windows=[],profile=[],climbs=[],steep=[];let total=0,known=0,gain=0,loss=0,runId=0;
 function put(w){windows.push(w);const b=bins[band(w.grade)];b.distanceM+=w.endM-w.startM;if(w.grade!==null){known+=w.endM-w.startM;b.gainM+=Math.max(0,w.endEle-w.startEle);b.lossM+=Math.max(0,w.startEle-w.endEle);}}
 function unknown(a,b){if(b>a)put({startM:a,endM:b,grade:null,startEle:null,endEle:null,runId:null});}
 function flush(run){if(run.length<2)return;const start=run[0].d,end=run.at(-1).d,len=end-start;if(len<s.minWindowM){unknown(start,end);return;}const n=Math.max(1,Math.round(len/s.windowM));let j=0;function interpolate(d){while(j+1<run.length-1&&run[j+1].d<d)j++;const a=run[j],b=run[j+1];return a.z+(b.z-a.z)*(d-a.d)/(b.d-a.d);}
 const id=++runId, samples=[];for(let i=0;i<=n;i++){const d=i===n?end:start+len*i/n;samples.push({d,z:interpolate(d)});}profile.push(samples);const gl=gainLoss(samples.map(p=>p.z),s.deadbandM);gain+=gl.gain;loss+=gl.loss;
 for(let i=1;i<samples.length;i++){const a=samples[i-1],b=samples[i];put({startM:a.d,endM:b.d,grade:100*(b.z-a.z)/(b.d-a.d),startEle:a.z,endEle:b.z,runId:id});}}
 for(const seg of item.segments){let run=[];for(let i=1;i<seg.length;i++){const a=seg[i-1],b=seg[i],d=metres(a,b),start=total;total+=d;if(d<=1e-6){if(a.ele!==b.ele){flush(run);run=[];}continue;}const valid=item.type==='trace'&&Number.isFinite(a.ele)&&Number.isFinite(b.ele)&&a.ele>=-500&&a.ele<=9000&&b.ele>=-500&&b.ele<=9000&&d<=s.maxEdgeM;if(!valid){flush(run);run=[];unknown(start,total);continue;}if(!run.length)run.push({d:start,z:a.ele});run.push({d:total,z:b.ele});}flush(run);}
 function detect(predicate,minLength,minGain){const out=[];let r=null;function finish(){if(r&&r.endM-r.startM>=minLength-1e-6&&r.gainM>=minGain-1e-6){r.lengthM=r.endM-r.startM;r.avgGrade=100*r.gainM/r.lengthM;out.push(r);}r=null;}
 for(const w of windows){if(w.grade===null||!predicate(w.grade)){finish();continue;}if(r&&(r.runId!==w.runId||Math.abs(r.endM-w.startM)>1e-5))finish();if(!r)r={startM:w.startM,endM:w.startM,runId:w.runId,gainM:0,maxGrade:-Infinity};r.endM=w.endM;r.gainM+=w.endEle-w.startEle;r.maxGrade=Math.max(r.maxGrade,w.grade);}finish();return out;}
 for(const r of detect(g=>g>=2.5-1e-9,s.minClimbM,s.minClimbGainM))climbs.push(r);for(const r of detect(g=>g>=s.steepGrade-1e-9,s.minSteepM,0))steep.push(r);for(const b of bins)b.percent=total?100*b.distanceM/total:0;
 return {distanceM:total,knownM:known,coverage:total?known/total:0,gainM:known?gain:null,lossM:known?loss:null,bins,profile,climbs,steep,windows,routeOnly:item.type!=='trace',partial:known<total-1e-6,navigationValidee:false};
}
