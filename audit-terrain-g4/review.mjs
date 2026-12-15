// G4 audit, local and read-only. Replays recorded regulation inputs, not raw GPS.
import {reviewG3,JSON_LIMIT,FIT_LIMIT} from '../audit-terrain-g3/review.mjs';
import {allShadowTests} from '../terrain-guide-g4/shadow.mjs';
import {initial,step,bandOf,grid} from '../terrain-guide-g4/range.mjs';
const check=(v,m)=>{if(!v)throw Error(m)};
const finite=Number.isFinite,integer=Number.isSafeInteger;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const pct=(n,d)=>d?Math.round(n/d*10000)/100:null;
const qualities=['unknown','exploratory','boundary-uncertain','class-consistent'];
const motions=['unknown','still','moving-with-cadence','moving-no-recent-crank','moving-cadence-unknown'];
const nullable=(v,min,max)=>v===null||finite(v)&&v>=min&&v<=max;
export function inspectShadow(d){
 check(d?.version==='Terrain-guide-G4'&&d.cache?.ok===true&&d.cache.passed===11&&d.cache.total===11,'G4 ou cache invalide');
 const t=allShadowTests(),s=d.shadowTests;
 check(t.total===92&&t.passed===92&&s?.total===92&&s.passed===92&&Array.isArray(s.checks)&&s.checks.length===92&&t.checks.every((x,i)=>s.checks[i]?.name===x.name&&s.checks[i]?.ok===true),'Témoins G4 divergents');
 check(Array.isArray(d.rows)&&d.rows.length<=5401,'Relevés G4 invalides');
 check(d.shadowFault===null||typeof d.shadowFault==='string'&&d.shadowFault.length>0&&d.shadowFault.length<=500,'État expérimental invalide');
 const failed=d.shadowFault!==null;
 check(failed?d.shadow===null:!!d.shadow,'Résumé expérimental incohérent');
 let reg=initial(),previousSecond=-1,previousDistance=0,previousRolling=0,lastSlot=0,stopped=false,observed=0,moving=0,short=0,long=0,both=0,course=0,native=0,targets=0,ascents=0,withoutCadence=0,qualifiedMotion=0,agreementSum=0,agreementMax=null,missing=0;
 const counts=Object.fromEntries(qualities.map(k=>[k,0])),byBand=Array.from({length:8},()=>0),events=[];
 for(const row of d.rows){
  check(row&&integer(row.second)&&row.second>previousSecond&&integer(row.elapsedMs)&&Math.floor(row.elapsedMs/1000)===row.second,'Chronologie G4 invalide');
  previousSecond=row.second;
  const g=row.shadow;
  if(g===null){check(failed,'Observation silencieuse absente');stopped=true;missing++;continue}
  check(!stopped&&g&&typeof g==='object','Reprise silencieuse non autorisée');
  check(qualities.includes(g.quality)&&motions.includes(g.motion)&&typeof g.ascentCandidate==='boolean','État silencieux invalide');
  check(finite(g.qualifiedDistanceM)&&g.qualifiedDistanceM>=previousDistance&&integer(g.rollingMs)&&g.rollingMs>=previousRolling&&g.rollingMs<=row.elapsedMs&&integer(g.hydrationSlot)&&g.hydrationSlot===Math.floor(g.rollingMs/600000),'Compteurs silencieux incohérents');
  check(nullable(g.gradeShort,-25,25)&&nullable(g.gradeLong,-25,25)&&nullable(g.altitudeAccuracy,0,1000000)&&nullable(g.courseDeg,0,360)&&g.courseDeg!==360&&nullable(g.nativeHeadingDeg,0,360)&&g.nativeHeadingDeg!==360,'Mesure expérimentale invalide');
  const valid=g.fixAt!==null;
  check(!valid||integer(g.fixAt)&&g.fixAt>=0&&row.elapsedMs>=g.fixAt&&row.elapsedMs-g.fixAt<=4000&&row.classification==='moving'&&finite(row.ageMs)&&row.ageMs>=0&&row.ageMs<=4000,'Position expérimentale périmée');
  for(const [k,min,max] of [['short',40,80],['long',100,180]]){
   const grade=g[k==='short'?'gradeShort':'gradeLong'],span=g[k+'SpanM'],error=g[k+'ErrorIndicative'];
   check(grade===null?span===null&&error===null:finite(span)&&span>=min&&span<=max&&finite(error)&&error>=0&&error<=1000/span,'Fenêtre de pente incohérente');
  }
  check(valid||g.quality==='unknown'&&g.gradeShort===null&&g.gradeLong===null&&g.courseDeg===null&&g.nativeHeadingDeg===null&&g.altitudeAccuracy===null,'Observation GPS sans position admissible');
  let quality='unknown';
  if(g.gradeShort!==null&&g.gradeLong!==null&&Math.abs(g.gradeShort-g.gradeLong)<=2&&g.longErrorIndicative<=2){
   const lo=bandOf(g.gradeLong-g.longErrorIndicative),hi=bandOf(g.gradeLong+g.longErrorIndicative),mid=bandOf(g.gradeLong);
   quality=lo!==null&&lo===hi&&hi===mid?'class-consistent':'boundary-uncertain';
  }else if(g.gradeShort!==null||g.gradeLong!==null)quality='exploratory';
  check(g.quality===quality,'Classe de qualité divergente');
  const cadence=valid&&row.cadenceValid&&row.cadenceLinked&&finite(row.cadenceRpm)?row.cadenceRpm:null;
  const motion=valid?(cadence!==null?'moving-with-cadence':row.cadenceState==='no-recent-crank'?'moving-no-recent-crank':'moving-cadence-unknown'):row.classification==='still'?'still':'unknown';
  check(g.motion===motion,'État de mouvement divergent');
  const slope=valid&&quality==='class-consistent'?g.gradeLong:null;
  reg=step(reg,{t:row.second+1,gps:slope!==null,slope,cadence,cadFresh:cadence!==null,motion:cadence!==null?'pedalage':motion==='still'?'arret':'indetermine',safe:cadence!==null},grid,'G4-DEMO');
  const expected=reg.last.candidate?{type:'cadence',direction:reg.last.candidate.direction,range:[...reg.last.range]}:null;
  check(same(g.target,reg.last.range)&&same(g.cadenceCandidate,expected)&&g.ascentCandidate===(slope!==null&&slope>=5),'Rejeu de régulation divergent');
  if(expected)events.push({second:row.second,...expected});
  if(g.hydrationSlot>lastSlot){lastSlot=g.hydrationSlot;events.push({second:row.second,type:'hydratation',slot:lastSlot});}
  observed++;counts[quality]++;if(valid)moving++;if(g.gradeShort!==null)short++;if(g.gradeLong!==null)long++;
  if(g.gradeShort!==null&&g.gradeLong!==null){both++;const diff=Math.abs(g.gradeShort-g.gradeLong);agreementSum+=diff;agreementMax=Math.max(agreementMax??0,diff);}
  if(g.courseDeg!==null)course++;if(g.nativeHeadingDeg!==null)native++;
  if(slope!==null){qualifiedMotion++;byBand[bandOf(slope)]++;}
  if(g.target)targets++;if(g.ascentCandidate)ascents++;if(valid&&cadence===null)withoutCadence++;
  previousDistance=g.qualifiedDistanceM;previousRolling=g.rollingMs;
 }
 if(!failed){
  const r=d.shadow;
  check(r.mode==='silent-observation'&&r.referenceGrid==='SIM23D2-DEMO-1'&&['coordinatesExported','routeGuidanceActive','audioActive','prescriptionActive','gradeValidated','coastingProven'].every(k=>r[k]===false),'Activation ou preuve non autorisée');
  check(finite(r.distanceQualifiedM)&&r.distanceQualifiedM>=previousDistance&&integer(r.rollingMs)&&r.rollingMs>=previousRolling&&r.rollingMs<=d.elapsedMs&&same(r.events,events),'Résumé silencieux divergent');
 }
 return {status:failed?'partial':'coherent',observedRows:observed,missingShadowRows:missing,movingRows:moving,shortGradeRows:short,longGradeRows:long,bothWindowsRows:both,classConsistentRows:qualifiedMotion,qualityCounts:counts,bandCounts:byBand,shortLongMeanAbsoluteDifference:both?agreementSum/both:null,shortLongMaximumDifference:agreementMax,courseRows:course,nativeHeadingRows:native,targetRows:targets,ascentCandidateRows:ascents,movingWithoutCadenceRows:withoutCadence,gradeCoveragePct:pct(long,moving),consistentCoveragePct:pct(qualifiedMotion,moving),observedEvents:events,rollingMsAtLastRow:previousRolling,distanceQualifiedAtLastRowM:previousDistance,regulationReplayVerified:true,rawGPSRecomputed:false,hydrationClockIndependentlyVerified:false,gradeAccuracyProven:false,referenceGridPersonal:false,coastingProven:false,audioTested:false,navigationTested:false};
}
export async function reviewG4(json,fitBytes=null,{active=()=>true}={}){
 check(typeof json==='string'&&json.length<=JSON_LIMIT&&active(),'Lecture G4 invalide');
 const d=JSON.parse(json);
 check(d?.version==='Terrain-guide-G4'&&d.cache?.ok===true&&d.cache.total===11&&d.cache.passed===11,'Version G4 requise');
 const projected={...d,version:'Terrain-guide-G3',cache:{ok:true,passed:8,total:8}};
 const base=await reviewG3(JSON.stringify(projected),fitBytes,{active});
 check(active(),'Lecture interrompue');
 let shadow=null,shadowError=null;
 try{shadow=inspectShadow(d)}catch(e){shadowError=String(e.message).slice(0,200)}
 check(active(),'Lecture interrompue');
 return {...base,schema:'G4-combined-review-v1',sourceVersion:d.version,sourceCache:{...d.cache},status:shadowError||shadow?.status==='partial'?'a-examiner':base.status,shadow,shadowError,gradeComparisonWithFitAuthorized:false,learningEligible:false,persisted:false};
}
export {JSON_LIMIT,FIT_LIMIT};
