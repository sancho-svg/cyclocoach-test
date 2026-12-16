// R18E — paired, descriptive comparison over the same independently reviewed course segments.
// Fixture-only; no inference of power, FTP, causality or physiological improvement.
const ck=(x,m)=>{if(!x)throw Error(m)},finite=Number.isFinite,range=(x,a,b)=>finite(x)&&x>=a&&x<=b,hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export const policy=Object.freeze({minimumPairedCoverage:.8,minimumSegmentM:50,minimumClimbM:300,minimumClimbGrade:2,minimumPedalingSeconds:30});
const round=x=>Math.round(x*100)/100;
function side(x){
 ck(x?.source==='simulation-fixture'&&range(x.movingS,1,86400)&&range(x.heartSeconds,0,x.movingS)&&range(x.pedalingSeconds,0,x.movingS)&&range(x.cadenceSeconds,0,x.pedalingSeconds)&&range(x.inTargetSeconds,0,x.cadenceSeconds),'invalid-observations');
 ck(x.heartSeconds===0?x.heartMean===null:range(x.heartMean,35,220),'invalid-heart');
 ck(x.cadenceSeconds===0?x.cadenceMean===null:range(x.cadenceMean,1,200),'invalid-cadence');
 return x;
}
function metrics(rows){
 let meters=0,time=0,heart=0,heartS=0,cad=0,cadS=0,pedaling=0,target=0,climb=0,climbS=0,climbHr=0,climbHrS=0,climbHrRise=0;
 for(const {distanceM,riseM,x} of rows){
  meters+=distanceM;time+=x.movingS;heartS+=x.heartSeconds;heart+=(x.heartMean??0)*x.heartSeconds;
  cadS+=x.cadenceSeconds;cad+=(x.cadenceMean??0)*x.cadenceSeconds;pedaling+=x.pedalingSeconds;target+=x.inTargetSeconds;
  if(riseM/distanceM*100>=policy.minimumClimbGrade){climb+=riseM;climbS+=x.movingS;if(x.heartSeconds===x.movingS){climbHr+=(x.heartMean??0)*x.heartSeconds;climbHrS+=x.heartSeconds;climbHrRise+=riseM}}
 }
 const sufficient=(n,d)=>d>0&&n/d>=policy.minimumPairedCoverage;
 return {speedKmh:time?round(meters/time*3.6):null,heartBpm:sufficient(heartS,time)?round(heart/heartS):null,cadenceRpm:pedaling>=policy.minimumPedalingSeconds&&sufficient(cadS,pedaling)?round(cad/cadS):null,targetPercent:pedaling>=policy.minimumPedalingSeconds&&sufficient(cadS,pedaling)?round(target/cadS*100):null,vam:climbS?round(climb/climbS*3600):null,vamPerHeart:sufficient(climbHrS,climbS)&&climbHr>0?round(climbHrRise*3600/climbHr):null,heartCoverage:time?round(heartS/time):0,cadenceCoverage:pedaling?round(cadS/pedaling):0};
}
export function compareSport({mode,referenceId,liveId,route,segments,context,verdict}={}){
 ck(mode==='simulation'&&hex(referenceId)&&hex(liveId)&&referenceId!==liveId&&route?.source==='simulation-fixture'&&range(route.lengthM,1000,300000)&&Array.isArray(segments)&&segments.length<=10000,'simulation-required');
 const base={schema:'R18E-sport-bilan-v1',status:'descriptive-only',scope:'observed-section-only',historical:null,live:null,deltas:null,physiologicalProgressProven:false,ftpEstimated:false,activePrescription:false,simulation:true};
 if(verdict?.status==='not-comparable'||context?.sameOrderedRouteReviewed!==true||context?.weatherComparable!==true||context?.effortComparable!==true||context?.stopsReviewed!==true||route.referenceId!==referenceId||route.liveId!==liveId)return {...base,reason:'comparability-unqualified'};
 let prev=0,pairedM=0,climbM=0;const a=[],b=[];
 for(const s of segments){
  ck(range(s.fromM,prev,route.lengthM)&&range(s.toM,s.fromM+policy.minimumSegmentM,route.lengthM)&&range(s.riseM,-.3*(s.toM-s.fromM),.3*(s.toM-s.fromM)),'segment-invalid');
  prev=s.toM;
  if(s.qualified!==true||s.sameOrderedSegmentReviewed!==true)continue;
  const h=side(s.historical),l=side(s.live),distanceM=s.toM-s.fromM;
  ck(distanceM/h.movingS*3.6<=126&&distanceM/l.movingS*3.6<=126,'speed-invalid');
  pairedM+=distanceM;if(s.riseM/distanceM*100>=policy.minimumClimbGrade)climbM+=distanceM;
  a.push({distanceM,riseM:s.riseM,x:h});b.push({distanceM,riseM:s.riseM,x:l});
 }
 const coverage=pairedM/route.lengthM;
 if(coverage<policy.minimumPairedCoverage)return {...base,reason:'paired-coverage-insufficient',pairedCoverage:round(coverage)};
 const h=metrics(a),l=metrics(b);
 if(climbM<policy.minimumClimbM){h.vam=null;l.vam=null;h.vamPerHeart=null;l.vamPerHeart=null}
 // Both sides must support a metric; do not compare a missing sensor to zero.
 const deltas={};for(const k of ['speedKmh','heartBpm','cadenceRpm','targetPercent','vam','vamPerHeart'])deltas[k]=h[k]!==null&&l[k]!==null?round(l[k]-h[k]):null;
 return {...base,status:'paired-fixture-comparison',reason:null,pairedCoverage:round(coverage),historical:h,live:l,deltas,commonCadenceTargetVerified:context.commonCadenceTargetReviewed===true,...(context.commonCadenceTargetReviewed===true?{}:{historical:{...h,targetPercent:null},live:{...l,targetPercent:null},deltas:{...deltas,targetPercent:null}})};
}
export function publicSummary(r){return {schema:r.schema,status:r.status,reason:r.reason,metricsAvailable:r.deltas?Object.values(r.deltas).filter(v=>v!==null).length:0,physiologicalProgressProven:false,ftpEstimated:false,activePrescription:false,simulation:true,privateValuesExported:false}}
