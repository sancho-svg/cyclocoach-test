import {reviewCalendarFromJournal,publicSummary} from './bridge.mjs';
import {previewSpecialAwareCalendar} from '../banc-r15d-repos-rendezvous/special.mjs';
import {input,journal} from '../banc-r14m-reservation/fixtures.mjs';
import {fixture} from '../banc-r14o-protocoles-guides/tests.mjs';
import {emptyJournal,appendScenario} from '../banc-r15m-journal-budget/journal.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function make({sameDay=false,future=false}={}){
 const a=input(),p=fixture(),date=future?'2026-12-20':'2026-12-14';
 p.selection.preview.ledger.months[1].date=date;p.selection.preview.rows[0].date=date;
 const scenario={mode:'simulation',input:p,cardiac:{source:'simulation-fixture',profileRevision:p.profile.revision,rest:60,threshold:150,max:180},classification:{source:'simulation-fixture',profileRevision:p.profile.revision,themeId:p.profile.themeId,sessionId:p.sessionId,intensity:'demanding'},date,planId:'guided-A'};
 const recordedAt=Date.parse((sameDay?'2026-12-14':'2026-12-13')+'T07:00:00Z');
 const budgetJournal=appendScenario({mode:'simulation',journal:emptyJournal(),expectedRevision:0,recordedAt,kind:'guided',scenario});
 const start=Date.parse(date+'T09:00:00Z');
 const timingEvidence=sameDay?[{source:'simulation-fixture',date,planId:'guided-A',recordedAt,inventoryComplete:true,startLogRead:true,startEventAt:start,matchedActivityId:'a1',intervals:[{id:'a1',start,end:start+3600000}]}]:[];
 return {mode:'simulation',input:a,budgetJournal,timingEvidence};
}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const run=(a=make())=>reviewCalendarFromJournal(a),today=r=>r.calendar.rows.find(x=>x.today);
 test('registre vide conserve exactement le calendrier de référence',()=>{const a=make();a.budgetJournal=emptyJournal();const r=run(a),p=previewSpecialAwareCalendar(a.input);return same(r.calendar,p)&&r.comparisons.length===0});
 test('dépassement précédent bloque rendez-vous du jour',()=>{const r=run();return r.comparisons[0].status==='above-budget'&&today(r).slot==='review-required'&&!today(r).appointment&&!today(r).reservation});
 test('plan du jour qualifié protège avant attribution rendez-vous',()=>{const r=run(make({sameDay:true}));return r.comparisons[0].status==='above-budget'&&today(r).reasons.includes('same-day-actual-above-budget')&&!today(r).appointment});
 test('chronologie inconnue conserve prudence explicite',()=>{const a=make({sameDay:true});a.timingEvidence=[];const r=run(a);return r.comparisons[0].status==='unqualified'&&today(r).reasons.includes('same-day-evidence-unqualified')});
 test('motifs du rapprochement affichés en français',()=>{const r=run(make({sameDay:true}));return r.view.rows.find(x=>x.date===r.view.asOf).explanations.some(s=>s.includes('budget'))});
 test('aucun budget futur activé automatiquement',()=>{const r=run(make({future:true}));return r.futureRecordsNotActivated===1&&r.comparisons.length===0&&r.calendar.summary.anticipatedLoadReview.reviewedBudgets===0});
 test('budget externe refusé',()=>{const a=make();a.input.budgets=[{upper:1}];return reject(()=>run(a))});
 test('prévision externe refusée',()=>{const a=make();a.input.forecast=[{upper:1}];return reject(()=>run(a))});
 test('fatigue actuelle prime sur calendrier',()=>{const a=make();a.input.journal=journal([[0,{fatigue:'high'}]]);const r=run(a);return !today(r).appointment&&today(r).slot!=='candidate'});
 test('données sources intactes, pas de rétablissement automatique',()=>{const a=make(),s=JSON.stringify(a),r=run(a);return s===JSON.stringify(a)&&!r.activePrescription&&!r.recoveryEstimated&&!r.catchUpRecommended&&!JSON.stringify(publicSummary(r)).includes('2026')});
 test('mode réel refusé',()=>reject(()=>run({...make(),mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
