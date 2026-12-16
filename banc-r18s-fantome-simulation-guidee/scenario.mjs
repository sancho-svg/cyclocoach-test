// Fixed synthetic fixtures only. No local archives, geolocation, sensors or real navigation.
import {createSimulation} from '../banc-r18q-fantome-progression/match.mjs';
import {createPauseSimulation} from '../banc-r18r-fantome-pause-guidee/pause.mjs';
import {distance} from '../banc-r17a-fantome-chronologie/timeline.mjs';
const xy=y=>({lat:49+y/111194.9266,lon:.2});
export function runScenario(){
 let along=0;const points=Array.from({length:201},(_,i)=>{if(i)along+=distance(xy((i-1)*6),xy(i*6));return {...xy(i*6),alongM:along,elapsedS:i}});
 const trace={schema:'R17A-ordered-trace-v1',clock:'elapsed',timerStrict:true,pauseS:0,gaps:[],points,elapsedS:200,lengthM:along};
 const sim=createSimulation(trace),frames=[],checks={};
 const gps=(t,y,extra={})=>({...xy(y),monoMs:t*1000,accuracyM:3,fresh:true,...extra});
 function frame(label,r,y,duration=1800){frames.push({kind:'progress',label,r,y,duration});return r}
 frame('Départ — confirmation du sens',sim.begin(gps(0,0)),0);
 sim.update(gps(1,6));let r=frame('Même progression',sim.update(gps(2,12)),12,2300);checks.equal=r.status==='tracking'&&Math.abs(r.display.advanceS)<.02;
 r=frame('Le fantôme est derrière',sim.update(gps(3,30)),30,2300);checks.advance=r.display.advanceS>1;
 r=frame('Le fantôme est devant',sim.update(gps(8,36)),36,2300);checks.delay=r.display.advanceS< -1;
 r=frame('Signal GPS insuffisant',sim.update(gps(9,42,{fresh:false})),42,2300);checks.loss=r.status==='suspended'&&r.display===null;
 sim.update(gps(10,48));r=frame('Alignement retrouvé — provisoire',sim.update(gps(11,54)),54,2300);checks.recovery=r.status==='tracking'&&r.display.provisional===true;
 r=frame('Détour — comparaison masquée',sim.update(gps(12,60,{detour:true})),60,2300);checks.detour=r.status==='non-comparable'&&r.display===null;
 const episode={source:'simulation-fixture',lowerMs:61000,upperMs:61000,cause:'voluntary-rest',causeVerified:true},site={source:'simulation-fixture',safeZoneReviewed:true,stopLocationVerified:true,trafficExcluded:true,id:'synthetic-site',alongM:500};
 const p=createPauseSimulation({episode,site,durationQualified:true});
 const obs=(t,x,v,over={})=>({monoMs:t*1000,alongM:x,speedMps:v,accuracyM:3,fresh:true,ordered:true,siteSafeNow:true,...over});
 function pause(label,r,duration=1800){frames.push({kind:'pause',label,r,duration});return r}
 r=pause('Pause historique qualifiée à proximité',p.update(obs(0,440,5)));checks.preAnnouncement=r.announcement==='approach-pause';
 r=pause('Immobilisation en cours de confirmation',p.update(obs(1,500,0)));checks.noEarlyCountdown=r.remainingMs===null;
 p.update(obs(2,500,0));p.update(obs(3,500,0));
 r=pause('Immobilisation confirmée',p.update(obs(4,500,0)));checks.countdown=r.remainingMs===61000;
 for(let t=5;t<=64;t++){r=p.update(obs(t,500,0));if([35,55].includes(t))pause('Compte à rebours accéléré',r,1300)}
 r=pause('Pause terminée — reprise seulement si sûre',p.update(obs(65,500,0)),2300);checks.safeRelease=r.state==='wait-safe-resume'&&r.remainingMs===0;
 r=pause('Reprise volontaire sûre observée',p.update(obs(66,502,2,{resumeSafe:true})),2300);checks.revalidate=r.state==='completed'&&r.comparisonRevalidationRequired===true;
 const notPlan=createPauseSimulation({episode:{...episode,cause:'traffic',causeVerified:true},site,durationQualified:true});checks.trafficExcluded=notPlan.status==='not-qualified';
 return {frames,checks,report:{schema:'R18S-ghost-guided-simulation-v1',status:Object.values(checks).every(Boolean)?'simulation-success':'simulation-refused',total:Object.keys(checks).length,passed:Object.values(checks).filter(Boolean).length,checks,simulationOnly:true,referenceApproved:false,realPerformanceCompared:false,activePrescription:false,privateValuesExported:false}};
}
