import {reviewAthleteEvidence} from './review.mjs';
import {now,feel,fixture} from './load-fixture.mjs';
import {series,indoor} from './performance-fixture.mjs';
export function runTests(){
 const checks=[],test=(name,fn)=>{try{checks.push({name,ok:fn()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const run=(o={})=>reviewAthleteEvidence({mode:'simulation',trend:fixture(),feel,reference:indoor,records:series(),now,...o});
 const reject=f=>{try{f();return false}catch{return true}};
 test('observation favorable sans feu vert',()=>{const r=run();return r.performanceSignal==='favorable-observation'&&!r.guidedSessionAuthorized&&!r.ftpAuthorized});
 test('symptômes prioritaires même performance favorable',()=>run({feel:{...feel,health:'warning'}}).caution==='stop-and-seek-medical-help');
 test('fatigue déclarée non annulée par progrès',()=>run({feel:{...feel,fatigue:'high'}}).caution==='defer-intensity-review');
 test('hausse de charge et FC moindre : signaux mixtes',()=>{const r=run({trend:fixture(i=>i>=35?60:20)});return r.interpretation==='mixed-signals'&&r.caution==='review-before-intensity'});
 test('FC plus élevée exige examen sans diagnostic',()=>{const r=run({records:series(indoor,145,135)});return r.performanceSignal==='review-adverse-observation'&&r.caution==='review-before-intensity'&&r.assessment.fatigue==='not-estimated'});
 test('charge inconnue ne devient pas récupération',()=>{const r=run({trend:fixture(()=>20,[40])});return r.caution==='insufficient-context'&&r.needs.includes('qualify-load-history')});
 test('aucun test comparable ne fabrique pas une forme',()=>{const r=run({reference:null,records:null});return r.performance===null&&r.caution==='insufficient-context'&&r.needs.includes('qualify-comparable-performance')});
 test('preuves insuffisantes signalées',()=>run({records:series().slice(0,3)}).performanceSignal==='inconclusive');
 test('pas de modification de seuil cardiaque par baisse FC',()=>!run().thresholdChangeAuthorized);
 test('entrée partielle rejetée',()=>reject(()=>run({reference:null})));
 test('sources intactes et aucune prescription',()=>{const trend=fixture(),records=series(),before=JSON.stringify([trend,records]),r=run({trend,records});return JSON.stringify([trend,records])===before&&!r.activePrescription&&!r.personalFeelingsExported&&!r.performance.coordinatesExported});
 test('simulation exclusivement',()=>reject(()=>run({mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
