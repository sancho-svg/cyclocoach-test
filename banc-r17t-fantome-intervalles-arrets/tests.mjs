import {inspectStopIntervals,publicSummary} from './intervals.mjs';
import {roadFixture} from '../banc-r17m-fantome-gps-lacunes/fixture.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const q=(o={})=>inspectStopIntervals(readFIT(roadFixture({elapsed:300.537,grade:0,windows:[[0,300]],...o})));
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 test('aucun arrêt chronométré individuel',()=>q().status==='no-long-timer-stop-observed');
 test('deux arrêts courts cumulés au-delà de 60 s',()=>{const r=q({timer:220.537,windows:[[0,50],[90,150],[190,300]]});return r.status==='no-long-timer-stop-observed'&&r.counts['ordinary-stop']===2&&r.declaredPauseMs===80000});
 test('pause longue individualisée',()=>{const r=q({timer:210.537,windows:[[0,100],[190,300]]});return r.status==='long-timer-stop-observed'&&r.episodes[0].recordedDurationMs===90000});
 test('durée au seuil incertaine',()=>q({timer:240.537,windows:[[0,100],[160,300]]}).status==='threshold-uncertain');
 test('59 secondes sous borne conditionnelle',()=>q({timer:241.537,windows:[[0,100],[159,300]]}).status==='no-long-timer-stop-observed');
 test('62 secondes au-delà de la borne',()=>q({timer:238.537,windows:[[0,100],[162,300]]}).status==='long-timer-stop-observed');
 test('pas de ventilation inventée du cumul sans événement',()=>q({timer:220.537,events:false}).status==='unknown');
 test('durées incohérentes refusées',()=>q({timer:280.537,windows:[[0,100],[190,300]]}).status==='unknown');
 test('cause historique reste inconnue',()=>q({timer:210.537,windows:[[0,100],[190,300]]}).episodes[0].cause==='unknown');
 test('immobilité chronomètre actif n’est pas oubliée',()=>q({edit:p=>p.i>=100&&p.i<=112?{...p,i:100,d:600,speed:0}:p}).motionUncertain);
 test('diagnostic agrégé sans dates ni durées personnelles',()=>{const r=publicSummary(q({timer:210.537,windows:[[0,100],[190,300]]}));return !Object.hasOwn(r,'episodes')&&!Object.hasOwn(r,'declaredPauseMs')&&!r.referenceApproved&&!r.privateValuesExported});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
