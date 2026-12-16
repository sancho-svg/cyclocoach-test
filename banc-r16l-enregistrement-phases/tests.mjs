import {createPhaseRecorder,publicSummary} from './recorder.mjs';
import {inspectPhaseTrace} from '../banc-r16k-trace-phases/trace.mjs';
const wall=Date.parse('2026-12-16T10:00:00Z'),mono=1000,p={kind:'ftp-review',planId:'p-fixture',startedAt:wall-1000,startOffsetS:600,durationS:1200};
const make=()=>createPhaseRecorder({mode:'simulation',started:p});
const start=r=>r.start({mono,wall});
function sample(r,e,extra={}){return r.observe({mono:mono+e,wall:wall+e,phase:e<600000?'warmup':e<1800000?'assessment':'assessment-end',qualified:true,...extra})}
function full(r=make()){start(r);for(let e=1000;e<=1800000;e+=1000)sample(r,e);return r.result()}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 test('trace prospective qualifiée par R16K',()=>{const r=full();return r.state==='completed'&&r.frameCount===1801&&inspectPhaseTrace({trace:r.trace,started:p,fitStart:wall,now:wall+1800000}).qualifiedInFixture});
 test('aucune trace de réussite avant fin',()=>{const r=make();start(r);sample(r,1000);return r.result().trace===null});
 test('trou non interpolé',()=>{const r=make();start(r);return sample(r,5000).reason==='trace-gap'&&r.result().trace===null});
 test('horloge civile divergente',()=>{const r=make();start(r);return sample(r,1000,{wall:wall+2500}).reason==='clock-divergent'});
 test('horloge monotone reculée',()=>{const r=make();start(r);sample(r,1000);return sample(r,500).reason==='clock-nonmonotonic'});
 test('mesure non qualifiée interrompt',()=>{const r=make();start(r);return sample(r,1000,{qualified:false}).state==='interrupted'});
 test('phase erronée interrompt',()=>{const r=make();start(r);return sample(r,1000,{phase:'assessment'}).reason==='phase-mismatch'});
 test('borne manquée jamais recréée',()=>{const r=make();start(r);for(let e=1000;e<600000;e+=1000)sample(r,e);return sample(r,601000).reason==='fixed-boundary-missing'});
 test('interruption explicite irréversible',()=>{const r=make();start(r);r.interrupt();return reject(()=>sample(r,1000))&&r.result().trace===null});
 test('départ hors fenêtre refusé',()=>make().start({mono,wall:wall+5000}).state==='interrupted');
 test('résultat ne permet pas de modifier trace interne',()=>{const r=make(),x=full(r);x.trace.frames[0].phase='wrong';return r.result().trace.frames[0].phase==='warmup'});
 test('aucun doublon de départ',()=>{const r=make();start(r);return reject(()=>start(r))});
 test('résumé sans dates, horloges, identifiants',()=>{const s=publicSummary(full());return !Object.hasOwn(s,'trace')&&!JSON.stringify(s).includes('p-fixture')&&!s.realClockProof&&!s.activePrescription});
 test('mode réel interdit',()=>reject(()=>createPhaseRecorder({mode:'live',started:p})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
