import {emptyLedger,previewAppointments,recordOutcome} from '../banc-r14a-rendez-vous/appointments.mjs';
import {emptyGhostHistory,previewGhostAppointment,threeMonthsAfter,publicSummary} from './calendar.mjs';
const id='a'.repeat(64),today='2026-10-01',ledger=emptyLedger({historyVerified:true,lastAssessment:{date:'2026-07-01',kind:'reference-no-power'}}),history=emptyGhostHistory({historyKnown:true});
const context={schema:'R10R-training-context-v1',activePrescription:false,caution:'no-reported-alert'};
const plan=(d,dates=[d])=>({schema:'R11Q-planning-preview-v1',asOf:d,activePrescription:false,plannedSlots:dates.length,rows:dates.map(date=>({date,slot:'candidate',status:'available',editable:true,requiresDayReview:true}))});
const selection={schema:'R17D-selection-v1',simulation:true,status:'fixture-candidate',candidate:{id}};
const cond=d=>({source:'simulation-fixture',date:d,activityId:id,routeQualified:true,weatherComparable:true,recoveryReviewed:true});
const run=(o={})=>{const d=o.today??today;return previewGhostAppointment({mode:'simulation',ledger,history,planning:plan(d),context,today:d,selection,conditions:cond(d),...o})};
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 test('premier fantôme trois mois après FTP',()=>run().summary.appointment==='ghost'&&run().summary.ghostDueDate===today);
 test('pas de créneau supplémentaire ni prescription',()=>{const r=run();return r.summary.additionalSlots===0&&r.rows[0].appointment.replacesMonthlyGuided&&!r.summary.activePrescription&&!r.readyForRealExecution});
 test('avant échéance : guidée ordinaire',()=>run({today:'2026-09-30'}).summary.appointment==='guided');
 test('FTP due prioritaire même non préparée',()=>{const r=run({today:'2027-01-01'});return r.summary.ghostDeferred&&r.summary.reason==='ftp-priority-or-history-unknown'&&r.summary.appointment==='guided'});
 test('FTP prête prioritaire',()=>run({today:'2027-01-01',assessmentReady:true}).summary.appointment==='ftp-review');
 test('historique inconnu ne fabrique pas une date',()=>run({history:emptyGhostHistory()}).summary.ghostDue===null);
 test('six mois depuis dernière réussite',()=>{const h={...history,attempts:[{date:'2026-04-01',activityId:id,attemptId:'one',state:'completed'}]};return run({history:h}).summary.ghostDueDate===today});
 test('interruption ne décale pas échéance',()=>{const h={...history,attempts:[{date:'2026-09-20',activityId:id,attemptId:'one',state:'interrupted'}]};return run({history:h}).summary.appointment==='ghost'});
 test('pas de deuxième tentative le même mois',()=>{const h={...history,attempts:[{date:today,activityId:id,attemptId:'one',state:'interrupted'}]};return run({history:h}).summary.reason==='already-attempted'});
 test('fatigue ou indisponibilité bloque le fantôme',()=>run({context:{...context,caution:'defer-intensity-review'}}).summary.appointment===null&&run({planning:plan(today,[])}).summary.appointment===null);
 test('FTP proche protégée',()=>run({today:'2026-12-15'}).summary.reason==='upcoming-assessment-protection');
 test('météo non comparable ou référence absente',()=>run({conditions:{...cond(today),weatherComparable:false}}).summary.reason==='conditions-not-qualified'&&run({selection:null}).summary.reason==='reference-not-qualified');
 test('conditions liées au parcours et au jour',()=>run({conditions:{...cond(today),activityId:'b'.repeat(64)}}).summary.reason==='conditions-not-qualified');
 test('fin de mois et année bissextile',()=>threeMonthsAfter('2027-11-30')==='2028-02-29'&&threeMonthsAfter('2026-01-31')==='2026-04-30');
 test('aperçu ne modifie aucun registre et export minimal',()=>{const s=JSON.stringify([history,ledger]),r=run();return s===JSON.stringify([history,ledger])&&!JSON.stringify(publicSummary(r)).includes(id)&&!r.ledgerModified});
 test('mode réel refusé',()=>reject(()=>run({mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
