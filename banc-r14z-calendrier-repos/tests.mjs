import {adaptRestPlanning} from './rest.mjs';
import {previewRestAwareCalendar} from './bridge.mjs';
import {input,journal} from '../banc-r14m-reservation/fixtures.mjs';
import {fixture,now} from '../banc-r14e-synthese-forme/load-fixture.mjs';
import {reviewLoadEvidence} from '../banc-r14c-charge-ponderee/evidence.mjs';
import {emptyLedger} from '../banc-r14a-rendez-vous/appointments.mjs';
import {setAvailability} from '../banc-r11n-disponibilites/availability.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
export function runPureTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const make=(fn)=>{const a=input();a.state.trend=fixture(fn);return a};
 const run=(a)=>{const load=reviewLoadEvidence({mode:'simulation',trend:a.state.trend,feel:{fatigue:'low',legs:'fresh',sleep:'good',stress:'low',health:'usual'},now:a.now});return adaptRestPlanning({...a,caution:'no-reported-alert',loadEvidence:load})};
 test('un jour ordinaire ne paraît pas exigeant à cause des jours sans vélo',()=>run(make(i=>i%2===0?20:0)).restDays===0);
 test('charge récente très supérieure aux jours actifs précédents',()=>run(make(i=>i===41?80:i%2===0?20:0)).rows.find(r=>r.date==='2026-12-17').slot==='coach-rest');
 test('référence trop rare ne donne pas une capacité inventée',()=>!run(make(i=>i<3?20:0)).historyCompleteForPilot);
 test('charge cumulée importante sans pic isolé',()=>run(make(i=>i>=39&&i<=41?25:i%2===0?20:0)).rows.find(r=>r.date===localDay(now)).reasons.includes('accumulated-recent-load'));
 return checks;
}
export function runTests(){
 const checks=runPureTests(),test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const heavy=()=>{const a=input();a.state.trend=fixture(i=>i===41?80:i%2===0?20:0);return a};
 test('échéance FTP ne peut pas écraser repos',()=>{const a=heavy();a.ledger=emptyLedger({historyVerified:true});a.assessmentReady=true;const r=previewRestAwareCalendar(a);return r.summary.ftpDeferred&&r.rows.some(x=>x.slot==='coach-rest')&&r.rows.every(x=>x.slot==='candidate'||!x.appointment&&!x.reservation)});
 test('créneau guidé maintenu dans situation favorable',()=>{const r=previewRestAwareCalendar(input());return r.summary.appointment==='guided'&&r.rows.filter(x=>x.appointment).length===1});
 test('repos prescrit jamais compté réalisé',()=>previewRestAwareCalendar(heavy()).rows.every(x=>!x.restActuallyCompleted));
 test('fatigue déclarée empêche rendez-vous même si charge légère',()=>{const a=input();a.journal=journal([[0,{fatigue:'high'}]]);const r=previewRestAwareCalendar(a);return !r.summary.appointment&&!r.summary.tentativeReservations});
 test('trois jours disponibles ne créent pas trois séances',()=>{const a=input();a.availability=setAvailability(a.availability,{asOf:localDay(a.now),expectedRevision:a.availability.revision,explicit:true,selected:['2026-12-17','2026-12-18','2026-12-19']},a.now);return previewRestAwareCalendar(a).summary.plannedSlots<=2});
 test('recalcul après sortie difficile : protection supplémentaire',()=>{const a=input(),b=previewRestAwareCalendar(a),c=previewRestAwareCalendar(heavy());return c.summary.restDays>b.summary.restDays&&c.summary.plannedSlots<=b.summary.plannedSlots});
 test('aucun cumul au recalcul, données intactes',()=>{const a=heavy(),s=JSON.stringify(a),r=previewRestAwareCalendar(a);return s===JSON.stringify(a)&&JSON.stringify(r)===JSON.stringify(previewRestAwareCalendar(a))&&!r.summary.persisted&&!r.summary.activePrescription});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
