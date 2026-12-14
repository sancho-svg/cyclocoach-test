import {diagnoseTimer,inspectTimer} from './timer.mjs';
import {describeGlobal} from '../banc-r5-bilan/global.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
const ok=(x,m='Assertion non satisfaite')=>{if(!x)throw Error(m)},fit=o=>new Uint8Array(qualifiedFixture(o));
const session=(events,{elapsed=100000,timer=elapsed}={})=>[{global:18,fields:{2:1000,7:elapsed,8:timer}},...events.map(([t,type,event=0])=>({global:21,fields:{253:t===null?null:1000+t,0:event,1:type}}))];
const diagnose=(events,opts)=>diagnoseTimer(session(events,opts));
const reason=(events,expected,opts)=>ok(diagnose(events,opts).reason===expected,expected);
async function rejects(f){let no=false;try{await f()}catch{no=true}ok(no,'Refus attendu')}
export async function runTests(){const checks=[];const test=async(name,f)=>{try{await f();checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 await test('Chronomètre exact, pauses et deux types d’arrêt',()=>{const v=diagnose([[0,0],[40,1],[60,0],[100,4]],{timer:80000});ok(v.strictTimerVerified&&v.differenceBand==='exact'&&v.typeCounts.stop===1&&v.typeCounts.stopAll===1)});
 await test('Absence de chronomètre, événements étrangers ignorés',()=>{reason([],'no-timer-events');reason([[0,0,8],[100,4,8]],'no-timer-events')});
 await test('Type d’événement non pris en charge identifié',()=>{const v=diagnose([[0,0],[50,8],[100,4]]);ok(v.reason==='unsupported-event-type'&&v.unsupportedTypes[0]===8&&!v.strictTimerVerified)});
 await test('Horodatage manquant et événements inversés',()=>{reason([[null,0],[100,4]],'timestamp-missing-or-invalid');reason([[0,0],[50,4],[49,0]],'events-out-of-order')});
 await test('Bornes de session et seconde finale fractionnaire',()=>{reason([[-1,0],[100,4]],'event-before-session');reason([[0,0],[101,4]],'event-after-session');reason([[0,0],[100,4]],'event-in-fractional-end-second',{elapsed:99999})});
 await test('Démarrage double, arrêt isolé et intervalle nul',()=>{reason([[0,0],[5,0],[100,4]],'start-while-running');reason([[10,4]],'stop-without-start');reason([[0,0],[0,4]],'zero-length-window')});
 await test('Fenêtre sans fermeture refusée',()=>reason([[0,0]],'unclosed-window'));
 await test('Écart sous-seconde distingué, sans qualification automatique',()=>{const v=diagnose([[0,0],[100,4]],{timer:99500});ok(v.reason==='duration-mismatch'&&v.differenceBand==='up-to-1s'&&v.differenceDirection==='events-longer'&&v.timerHasFraction&&!v.strictTimerVerified)});
 await test('Écarts importants et direction distingués',()=>{let v=diagnose([[0,0],[90,4]]);ok(v.differenceBand==='over-5s'&&v.differenceDirection==='events-shorter');v=diagnose([[0,0],[100,4]],{timer:97500});ok(v.differenceBand==='2-to-5s'&&v.differenceDirection==='events-longer')});
 await test('Accord avec le banc Bilan sur les FIT fictifs',async()=>{for(const opts of [{},{events:false},{timer:80},{elapsed:100,timer:80,windows:[[0,40],[60,100]]}]){const b=fit(opts),a=await inspectTimer(b),v=await describeGlobal(b);ok(a.technical.strictTimerVerified===v.observed.timerVerified)}});
 await test('Diagnostic technique sans date, durée, identité ou empreinte FIT',async()=>{const b=fit({}),before=b.slice(),v=await inspectTimer(b);ok(Object.keys(v).sort().join(',')==='associationAuthorized,crcVerified,learningEligible,ok,persisted,phaseAttributionAuthorized,technical'&&b.every((x,i)=>x===before[i]));ok(Object.keys(v.technical).sort().join(',')==='differenceBand,differenceDirection,elapsedHasFraction,reason,strictTimerVerified,timerHasFraction,typeCounts,unsupportedTypes')});
 await test('CRC incorrect et interruption refusés',async()=>{const b=fit({});await rejects(()=>inspectTimer(b,{active:()=>false}));b[b.length-3]^=1;await rejects(()=>inspectTimer(b))});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
