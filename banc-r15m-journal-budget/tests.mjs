import {emptyJournal,appendScenario,compareAndProtect,publicSummary} from './journal.mjs';
import {fixture} from '../banc-r14o-protocoles-guides/tests.mjs';
const DAY=86400000;
function scenario(){const input=fixture();return {mode:'simulation',input,cardiac:{source:'simulation-fixture',profileRevision:input.profile.revision,rest:60,threshold:150,max:180},classification:{source:'simulation-fixture',profileRevision:input.profile.revision,themeId:input.profile.themeId,sessionId:input.sessionId,intensity:'demanding'},date:'2026-12-20',planId:'guided-A'}}
const recordedAt=Date.parse('2026-12-19T12:00:00Z');
const append=(j=emptyJournal(),s=scenario(),at=recordedAt)=>appendScenario({mode:'simulation',journal:j,expectedRevision:j.revision,recordedAt:at,kind:'guided',scenario:s});
function make(lo=15,hi=lo,journal=append()){
 const now=Date.parse('2026-12-21T12:00:00Z'),d=n=>new Date(now+n*DAY).toISOString().slice(0,10);
 const trend={rows:Array.from({length:43},(_,i)=>({date:d(i-42),closed:i<42,strictLower:i===41?lo:0,strictUpper:i===41?hi:0,recordedSessions:i===41?1:0}))};
 const planning={asOf:d(0),restModel:'R14Z-v1',simulation:true,activePrescription:false,plannedSlots:3,removedCandidates:0,rows:Array.from({length:3},(_,i)=>({date:d(i),editable:true,status:'available',slot:'candidate',decision:'session-opportunity',reasons:[]}))};
 return {mode:'simulation',journal,planning,trend,now};
}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const run=(a=make())=>compareAndProtect(a);
 test('budget guidé recalculé avant la journée et copie indépendante',()=>{const a=scenario(),j=append(emptyJournal(),a);a.cardiac.max=200;return j.records[0].upper===12&&j.records[0].recordedBeforeDay&&Object.isFrozen(j.records[0])});
 test('registre précédent intact et révision incrémentée',()=>{const j=emptyJournal(),n=append(j);return j.revision===0&&j.records.length===0&&n.revision===1&&Object.isFrozen(n.records)});
 test('doublon de date ou identifiant refusé',()=>reject(()=>append(append())));
 test('révision périmée refusée',()=>reject(()=>appendScenario({mode:'simulation',journal:append(),expectedRevision:0,recordedAt,kind:'guided',scenario:scenario()})));
 test('ajout rétrospectif refusé',()=>reject(()=>append(emptyJournal(),scenario(),Date.parse('2026-12-21T12:00:00Z'))));
 test('dépassement certain réexamine deux jours, sans augmenter charge',()=>{const r=run();return r.comparisons[0].status==='above-budget'&&r.planning.rows[0].slot==='review-required'&&r.planning.rows[1].slot==='review-required'&&!r.catchUpRecommended});
 test('chevauchement traité comme incertitude',()=>{const r=run(make(10,15));return r.comparisons[0].status==='overlap-budget'&&r.planning.executedLoadReview.overruns===0&&r.planning.rows[0].slot==='review-required'});
 test('charge inférieure sans rattrapage ni feu vert',()=>{const r=run(make(5));return r.comparisons[0].status==='below-budget'&&r.planning.plannedSlots===3&&!r.recoveryEstimated});
 test('égalité du plafond',()=>run(make(12)).comparisons[0].status==='at-budget');
 test('jour incomplet non assimilé à repos',()=>{const a=make();a.trend.rows[41].closed=false;a.trend.rows[41].strictLower=null;const r=run(a);return r.comparisons[0].status==='unqualified'&&r.planning.rows[0].slot==='review-required'});
 test('plan du jour sans preuve antérieure à effort non admissible R15A',()=>{const j=append(emptyJournal(),scenario(),Date.parse('2026-12-20T08:00:00Z')),r=run(make(15,15,j));return r.sameDayUnqualified===1&&r.comparisons[0].status==='unqualified'&&r.planning.executedLoadReview.overruns===0&&r.planning.rows[0].slot==='review-required'&&r.planning.rows[1].slot==='review-required'});
 test('enregistrement postérieur à la date de revue refusé',()=>{const a=make();a.now=recordedAt-1000;return reject(()=>run(a))});
 test('repos déjà protégé maintenu',()=>{const a=make();a.planning.rows[0].slot='coach-rest';a.planning.plannedSlots=2;return run(a).planning.rows[0].slot==='coach-rest'});
 test('sources intactes et résumé sans dates ni valeurs privées',()=>{const a=make(),s=JSON.stringify(a),r=run(a);return s===JSON.stringify(a)&&!JSON.stringify(publicSummary(r)).includes('2026')&&!r.clockProofEstablished&&!r.actualLoadAttributedToSession});
 test('mode réel interdit',()=>reject(()=>run({...make(),mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
