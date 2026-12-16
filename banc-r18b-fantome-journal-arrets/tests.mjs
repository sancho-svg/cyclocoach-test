import {createStopJournal,publicSummary} from './journal.mjs';
const obs=(t,moving=true,extra={})=>({source:'simulation-fixture',t,gpsQualified:true,routeCertain:true,speedKmh:moving?20:0,stationaryVerified:!moving,movementVerified:moving,...extra});
const ctx={sameOrderedPositionReviewed:true,routeCertain:true,safeContext:true,moving:true};
const historical={source:'simulation-fixture',elapsedMs:[10000,10000],stops:[],coverageReviewed:true};
const journey=()=>{const j=createStopJournal({mode:'simulation'});j.observe(obs(0));j.observe(obs(1000));for(let i=2;i<=5;i++)j.observe(obs(i*1000,false));j.observe(obs(6000));return j};
const review=(j,cause='traffic')=>j.reviewEpisode(0,{source:'simulation-fixture',independentlyReviewed:true,startMs:1000,endMs:6000,cause});
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 test('immobilité observée bornée entre deux passages en mouvement',()=>{const r=journey().status(),s=r.clock.stops[0];return s.durationMs[0]===3000&&s.durationMs[1]===5000&&s.cause==='unknown'});
 test('aucune cause déduite de la durée',()=>journey().compare(historical,ctx).adjustedDeltaMs===null);
 test('arrêt en cours masque la comparaison',()=>{const j=createStopJournal({mode:'simulation'});j.observe(obs(0));j.observe(obs(1000,false));return j.status().openStop&&j.compare(historical,ctx).adjustedDeltaMs===null});
 test('arrêt routier revu : déduction bornée',()=>{const j=journey();review(j);const r=j.compare(historical,ctx);return r.rawDeltaMs[0]===4000&&r.adjustedDeltaMs[0]===7000&&r.adjustedDeltaMs[1]===9000});
 test('arrêt volontaire revu : aucune déduction',()=>{const j=journey();review(j,'voluntary-rest');return j.compare(historical,ctx).adjustedDeltaMs[0]===4000});
 test('arrêt bref ordinaire revu : aucune déduction',()=>{const j=journey();review(j,'ordinary');return j.compare(historical,ctx).trafficDeduction.live[1]===0});
 test('preuve de cause non liée au bon intervalle refusée',()=>reject(()=>journey().reviewEpisode(0,{source:'simulation-fixture',independentlyReviewed:true,startMs:0,endMs:6000,cause:'traffic'})));
 test('revue contradictoire après validation refusée',()=>{const j=journey();review(j);return reject(()=>review(j,'ordinary'))});
 test('lacune horloge interdit la comparaison',()=>{const j=journey();review(j);return j.observe(obs(9000)).state==='suspended'&&j.compare(historical,ctx).adjustedDeltaMs===null});
 test('GPS douteux suspend sans inventer la suite',()=>{const j=journey();return j.observe(obs(7000,true,{gpsQualified:false})).reason==='observation-unqualified'});
 test('mouvement ambigu refuse une fausse durée',()=>{const j=journey();return j.observe(obs(7000,true,{speedKmh:1})).reason==='motion-uncertain'});
 test('un seul échantillon immobile ne suffit pas à déduire une durée',()=>{const j=createStopJournal({mode:'simulation'});j.observe(obs(0));j.observe(obs(1000,false));j.observe(obs(2000));j.reviewEpisode(0,{source:'simulation-fixture',independentlyReviewed:true,startMs:0,endMs:2000,cause:'traffic'});return j.compare(historical,ctx).adjustedDeltaMs===null});
 test('horloge non croissante refusée',()=>journey().observe(obs(6000)).reason==='clock-gap');
 test('mode réel refusé et export sans chronométrage privé',()=>reject(()=>createStopJournal({mode:'live'}))&&!Object.hasOwn(publicSummary(journey().status()),'clock'));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
