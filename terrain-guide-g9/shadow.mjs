import {AltitudeTrend} from './trend.mjs';
import {fixFrom,metres} from './engine.mjs';
import {initial,step,bandOf,grid,tests as rangeTests} from './range.mjs';
import {RollingHydration} from './clock.mjs';
const finite=Number.isFinite,rad=Math.PI/180;
const goodAlt=f=>finite(f.altitude)&&finite(f.altitudeAccuracy)&&f.altitudeAccuracy<=5;
const blank=()=>({fixAt:null,qualifiedDistanceM:0,gradeShort:null,gradeLong:null,altitudeAccuracy:null,shortSpanM:null,longSpanM:null,shortErrorIndicative:null,longErrorIndicative:null,courseDeg:null,nativeHeadingDeg:null,quality:'unknown',gradeReason:'gps-no-recent-fix',targetReason:'grade-not-qualified',trend:null,target:null,ascentCandidate:false,rollingMs:0,hydrationSlot:0,cadenceCandidate:null,motion:'unknown'});
function course(a,b){const p=a.lat*rad,q=b.lat*rad,l=(b.lon-a.lon)*rad;return (Math.atan2(Math.sin(l)*Math.cos(q),Math.cos(p)*Math.sin(q)-Math.sin(p)*Math.cos(q)*Math.cos(l))/rad+360)%360;}
function windowGrade(points,min,max){
 const p=points.at(-1),q=[...points].reverse().find(x=>p.d-x.d>=min);
 if(!q||p.d-q.d>max)return null;
 const span=p.d-q.d,z=100*(p.altitude-q.altitude)/span,error=100*(p.altitudeAccuracy+q.altitudeAccuracy)/span;
 if(!finite(z)||Math.abs(z)>25)return null;
 return {z,span,error};
}
// Exploratory estimates: accuracy fields are not hard error bounds.
export class Shadow{
 constructor(){this.last=null;this.points=[];this.distance=0;this.lastFixAt=null;this.geo=blank();this.reg=initial();this.clock=new RollingHydration();this.lastSlot=0;this.notices=[];this.lastRow=null;this.gradeReasons={};this.targetReasons={};this.trend=new AltitudeTrend();this.trendCounts={};}
 gap(){this.last=null;this.points=[];this.lastFixAt=null;this.geo=blank();this.trend.reset();this.clock.gap();}
 ingest(p,wall,t,kind,accepted){
  const f=accepted?fixFrom(p,wall):null;
  if(!f||!Number.isSafeInteger(t)||t<0||this.lastFixAt!==null&&t<=this.lastFixAt){this.gap();return;}
  this.clock.observe(t,kind==='moving'?'moving':kind==='still'?'still':'unknown');
  const g=blank(),old=this.last,delta=old?(t-old.at)/1000:0,dist=old?metres(old,f):0;
  const moving=kind==='moving'&&f.accuracy<=15&&f.speed!==null&&f.speed>=1.5;
  const continuous=moving&&old?.moving&&delta>0&&delta<=4&&dist>0&&dist<=Math.min(100,Math.max(12,(old.speed+f.speed)/2*delta*2+8));
  if(!continuous){this.points=[];}else{this.distance+=dist;}
  this.last={...f,at:t,moving};this.lastFixAt=t;
  g.fixAt=t;g.qualifiedDistanceM=this.distance;g.altitudeAccuracy=f.altitudeAccuracy;
  g.gradeReason=kind==='still'?'stationary':f.accuracy>15?'horizontal-accuracy':f.speed===null?'native-speed-missing':!moving?'motion-unqualified':f.altitude===null?'altitude-missing':f.altitudeAccuracy===null?'altitude-accuracy-missing':!goodAlt(f)?'altitude-accuracy-high':!continuous?'continuity-reset':'window-too-short';
  const heading=p.coords.heading;
  g.nativeHeadingDeg=moving&&finite(heading)&&heading>=0&&heading<360?heading:null;
  if(continuous&&dist>=8)g.courseDeg=course(old,f);
  if(!moving||!goodAlt(f)||!continuous||!old||!goodAlt(old))this.points=[];
  if(moving&&goodAlt(f)){
   this.points.push({...f,d:this.distance,at:t});
   this.points=this.points.filter(x=>this.distance-x.d<=180&&t-x.at<=150000).slice(-600);
   const a=windowGrade(this.points,40,80),b=windowGrade(this.points,100,180);
   for(const [v,k] of [[a,'Short'],[b,'Long']])if(v){g['grade'+k]=v.z;g[k.toLowerCase()+'SpanM']=v.span;g[k.toLowerCase()+'ErrorIndicative']=v.error;}
   if(a&&b&&Math.abs(a.z-b.z)<=2&&b.error<=2){
    const lo=bandOf(b.z-b.error),hi=bandOf(b.z+b.error),mid=bandOf(b.z);
    g.quality=lo!==null&&lo===hi&&hi===mid?'class-consistent':'boundary-uncertain';g.gradeReason=g.quality==='class-consistent'?'qualified':'boundary-uncertain';
   }else if(a||b){g.quality='exploratory';g.gradeReason=a&&b?'windows-disagree-or-error':'window-too-short';}
  }
  if(!continuous)this.trend.reset();g.trend=this.trend.observe({t,d:this.distance,z:f.altitude,verticalAccuracy:f.altitudeAccuracy,eligible:moving});
  g.motion=moving?'moving':kind==='still'?'still':'unknown';this.geo=g;
 }
 sample(row){
  const t=row.second+1,valid=this.lastFixAt!==null&&row.elapsedMs>=this.lastFixAt&&row.elapsedMs-this.lastFixAt<=4000&&row.classification==='moving'&&finite(row.ageMs)&&row.ageMs>=0&&row.ageMs<=4000;
  const recent=this.lastFixAt!==null&&row.elapsedMs>=this.lastFixAt&&row.elapsedMs-this.lastFixAt<=4000&&finite(row.ageMs)&&row.ageMs>=0&&row.ageMs<=4000;
  const g=valid?{...this.geo}:{...blank(),gradeReason:recent?this.geo.gradeReason:'gps-no-recent-fix',qualifiedDistanceM:this.distance,motion:row.classification==='still'?'still':'unknown'};
  if(!valid)g.trend=null;
  if(!valid&&recent&&g.gradeReason==='qualified')g.gradeReason='motion-unqualified';
  const slope=valid&&g.quality==='class-consistent'?g.gradeLong:null;
  const cadence=valid&&row.cadenceValid&&row.cadenceLinked&&finite(row.cadenceRpm)?row.cadenceRpm:null;
  // Hypothetical regulation only, never actual safety clearance or audio.
  this.reg=step(this.reg,{t,gps:slope!==null,slope,cadence,cadFresh:cadence!==null,motion:cadence!==null?'pedalage':g.motion==='still'?'arret':'indetermine',safe:cadence!==null},grid,'G4-DEMO');
  g.target=this.reg.last.range;g.targetReason=g.target?'fictive-range':slope===null?'grade-not-qualified':slope<0?'descent-or-no-range':cadence===null?'cadence-unavailable':'regulation-not-ready';const tr=g.trend?.reason??'no-current-trend';this.trendCounts[tr]=(this.trendCounts[tr]??0)+1;this.gradeReasons[g.gradeReason]=(this.gradeReasons[g.gradeReason]??0)+1;this.targetReasons[g.targetReason]=(this.targetReasons[g.targetReason]??0)+1;g.ascentCandidate=slope!==null&&slope>=5;
  g.cadenceCandidate=this.reg.last.candidate?{type:'cadence',direction:this.reg.last.candidate.direction,range:[...g.target]}:null;
  if(g.cadenceCandidate)this.notices.push({second:row.second,...g.cadenceCandidate});
  const h=this.clock.snapshot();g.rollingMs=h.rollingMs;g.hydrationSlot=h.slot;
  if(h.slot>this.lastSlot){this.lastSlot=h.slot;this.notices.push({second:row.second,type:'hydratation',slot:h.slot});}
  g.motion=valid?(cadence!==null?'moving-with-cadence':row.cadenceState==='no-recent-crank'?'moving-no-recent-crank':'moving-cadence-unknown'):g.motion;
  this.lastRow=g;return g;
 }
 report(){return {mode:'silent-observation',trendCounts:{...this.trendCounts},gradeReasons:{...this.gradeReasons},targetReasons:{...this.targetReasons},distanceQualifiedM:this.distance,rollingMs:this.clock.rollingMs,events:this.notices.slice(),coordinatesExported:false,routeGuidanceActive:false,audioActive:false,prescriptionActive:false,gradeValidated:false,coastingProven:false,referenceGrid:'SIM23D2-DEMO-1'};}
}
export function runShadowTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const make=(i,{grade=5,accuracy=1,altitudeAccuracy=.2,speed=5,heading=0}={})=>({timestamp:1700000000000+i*1000,coords:{latitude:i*5/111194.9266,longitude:0,accuracy,speed,altitude:100+i*5*grade/100,altitudeAccuracy,heading}});
 const row=(i,extra={})=>({second:i,elapsedMs:i*1000,classification:'moving',ageMs:0,cadenceValid:true,cadenceLinked:true,cadenceRpm:80,cadenceState:'measured',...extra});
 function feed(s,i,opts={},r={},kind='moving',accepted=true){const p=make(i,opts);s.ingest(p,p.timestamp,i*1000,kind,accepted);return s.sample(row(i,r));}
 function run(n,opts={}){const s=new Shadow();for(let i=0;i<n;i++)feed(s,i,opts);return s;}
 check('Pente absente sans distance suffisante',()=>run(5).lastRow.gradeLong===null);
 check('Pente 5 % reconstruite sur deux fenêtres',()=>{let s=run(45);return Math.abs(s.lastRow.gradeLong-5)<.01&&Math.abs(s.lastRow.gradeShort-5)<.01});
 check('Cible démonstration montée après stabilisation',()=>String(run(45).lastRow.target)==='89,91');
 check('Descente sans cible',()=>run(45,{grade:-5}).lastRow.target===null);
 check('Altitude imprécise exclue',()=>run(45,{altitudeAccuracy:30}).lastRow.gradeLong===null);
 check('GPS imprécis exclu',()=>run(45,{accuracy:25}).lastRow.gradeLong===null);
 check('Frontière incertaine sans cible',()=>run(45,{grade:4.5,altitudeAccuracy:1}).lastRow.target===null);
 check('Cadence absente jamais remplacée par zéro',()=>{let s=run(45);let g=feed(s,45,{}, {cadenceValid:false,cadenceRpm:null,cadenceState:'no-recent-crank'});return g.cadenceCandidate===null&&g.motion==='moving-no-recent-crank'});
 check('GPS perdu : pente et cible retirées',()=>{let s=run(45);let g=feed(s,45,{}, {},'unknown',false);return g.gradeLong===null&&g.target===null});
 check('Pas de pente à cheval sur un arrêt',()=>{let s=run(45);feed(s,45,{speed:0},{classification:'still'},'still');return feed(s,46).gradeLong===null});
 check('Pas de réutilisation de pente périmée',()=>{let s=run(45);return s.sample(row(50)).target===null});
 check('Hydratation à 600 s qualifiées, un seul événement',()=>{let s=run(610);return s.report().events.filter(e=>e.type==='hydratation').length===1&&s.clock.rollingMs===609000});
 check('Pause ne produit pas de temps de roulage',()=>{let s=run(10);for(let i=10;i<20;i++)feed(s,i,{speed:0},{classification:'still'},'still');return s.clock.rollingMs===9000});
 check('Candidat correction silencieuse espacé',()=>{let n=run(200).report().events.filter(e=>e.type==='cadence');return n.length>=2&&n.slice(1).every((e,i)=>e.second-n[i].second>=60)});
 check('Aucune coordonnée ni prescription exportée',()=>{let s=run(45),r=s.report();return !r.coordinatesExported&&!r.audioActive&&!r.prescriptionActive&&!JSON.stringify(s.lastRow).includes('latitude')});
 check('Distance GPS qualifiée, pas distance totale',()=>{let s=run(45);return Math.abs(s.distance-220)<.01&&s.report().gradeValidated===false});
 check('Mode ascension candidat uniquement',()=>{let s=run(45,{grade:6});return s.lastRow.ascentCandidate===true&&s.report().routeGuidanceActive===false});
 check('Aucun cap fabriqué depuis vitesse seule',()=>{let s=run(10,{heading:null});return s.lastRow.nativeHeadingDeg===null});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export function allShadowTests(){const a=runShadowTests(),b=rangeTests();const checks=[...a.checks,...b];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
