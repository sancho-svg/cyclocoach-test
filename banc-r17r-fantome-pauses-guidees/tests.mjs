import {createGuidedPause,publicSummary} from './pause.mjs';
const plan={source:'simulation-fixture',historicalPauseVerified:true,historicalStopCause:'voluntary-rest',historicalCauseVerified:true,safeZoneReviewed:true,id:'demo',alongM:1000,durationMs:90000};
const obs=(t,along=1000,patch={})=>({mode:'simulation',monoMs:t*1000,alongM:along,speedKmh:0,stationaryConfirmed:true,stopCause:'voluntary-rest',routeCertain:true,gpsFresh:true,safeToStop:true,safeToRemain:true,safeToResume:true,...patch});
const make=()=>createGuidedPause({mode:'simulation',plan});
function hold(){const r=make();r.observe(obs(0,800,{speedKmh:20,stationaryConfirmed:false}));for(let i=1;i<=4;i++)r.observe(obs(i));return r}
function ready(){const r=hold();for(let i=5;i<=91;i++)r.observe(obs(i));return r}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 test('annonce avant le point de pause',()=>make().observe(obs(0,800,{speedKmh:20,stationaryConfirmed:false})).event==='prepare-safe-stop');
 test('aucun décompte en roulant',()=>{const r=make();r.observe(obs(0,800));const v=r.observe(obs(1,1000,{speedKmh:10,stationaryConfirmed:false}));return v.remainingMs===null&&v.state==='warning'});
 test('décompte après immobilité confirmée',()=>{const v=hold().status();return v.state==='holding'&&v.remainingMs===87000});
 test('fin de pause avec annonce de reprise sûre',()=>ready().status().state==='ready-to-resume');
 test('reprise qualifiée après le temps prévu',()=>{const v=ready().observe(obs(92,1002,{speedKmh:7,stationaryConfirmed:false}));return v.state==='completed'&&v.pauseMatched});
 test('arrêt dangereux : comparaison suspendue',()=>{const r=make();r.observe(obs(0,800));return r.observe(obs(1,1000,{safeToStop:false})).reason==='stop-unsafe-or-unverified'});
 test('point dépassé : aucun demi-tour imposé',()=>{const r=make();r.observe(obs(0,800));return r.observe(obs(1,1050)).reason==='pause-point-passed'});
 test('départ anticipé : référence non comparable',()=>{const v=hold().observe(obs(5,1001,{speedKmh:5,stationaryConfirmed:false}));return v.state==='suspended'&&!v.pauseMatched});
 test('rester arrêté devient dangereux',()=>hold().observe(obs(5,1000,{safeToRemain:false})).reason==='remaining-unsafe-or-unverified');
 test('redémarrage dangereux jamais demandé de force',()=>ready().observe(obs(92,1001,{speedKmh:5,stationaryConfirmed:false,safeToResume:false})).reason==='restart-not-qualified');
 test('arrêt prolongé conservé et non effacé',()=>{const r=ready();r.observe(obs(92));r.observe(obs(93));return r.observe(obs(94)).reason==='additional-stop-time'});
 test('GPS ou horloge non qualifiés',()=>hold().observe(obs(5,1000,{gpsFresh:false})).state==='suspended'&&hold().observe(obs(10)).reason==='clock-or-observation-gap');
 test('plan sans lieu sûr ou preuve historique refusé',()=>reject(()=>createGuidedPause({mode:'simulation',plan:{...plan,safeZoneReviewed:false}}))&&reject(()=>createGuidedPause({mode:'simulation',plan:{...plan,historicalPauseVerified:false}})));
 test('mode réel et audio non autorisés',()=>reject(()=>createGuidedPause({mode:'live',plan}))&&!publicSummary(hold().status()).realAudioEnabled&&!publicSummary(hold().status()).privateValuesExported);
 test('pause trop courte refusée',()=>reject(()=>createGuidedPause({mode:'simulation',plan:{...plan,durationMs:60000}})));
 test('feu rouge historique jamais reproduit comme pause',()=>reject(()=>createGuidedPause({mode:'simulation',plan:{...plan,historicalStopCause:'traffic'}})));
 test('origine historique inconnue refusée',()=>reject(()=>createGuidedPause({mode:'simulation',plan:{...plan,historicalCauseVerified:false}}))&&reject(()=>createGuidedPause({mode:'simulation',plan:{...plan,historicalStopCause:'unknown'}})));
 test('feu rouge pendant approche : aucun décompte ni consigne de reprise',()=>{const r=make();r.observe(obs(0,800,{speedKmh:20,stationaryConfirmed:false}));const v=r.observe(obs(1,1000,{stopCause:'traffic',safeToStop:false}));return v.event==='traffic-stop-neutral'&&v.remainingMs===null&&!v.pauseMatched});
 test('cause inconnue ne valide pas une pause',()=>{const r=make();r.observe(obs(0,800));return r.observe(obs(1,1000,{stopCause:'unknown'})).reason==='stop-cause-unverified'});
 test('conflit entre pause guidée et circulation : comparaison suspendue',()=>hold().observe(obs(5,1000,{stopCause:'traffic'})).reason==='traffic-conflicts-with-rest');
 test('pause présumée longue avec preuve de durée et exclusion du trafic admise en simulation',()=>{const p={...plan,historicalStopCause:'presumed-long-pause',historicalCauseVerified:false,historicalThresholdVerified:true,trafficExcluded:true};return createGuidedPause({mode:'simulation',plan:p}).status().state==='approach'});
 test('présomption seule ne suffit pas pour arrêter',()=>reject(()=>createGuidedPause({mode:'simulation',plan:{...plan,historicalStopCause:'presumed-long-pause',historicalCauseVerified:false,historicalThresholdVerified:true,trafficExcluded:false}})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
