import {calendarView,previewCalendarView,publicSummary} from './view.mjs';
import {input,journal} from '../banc-r14m-reservation/fixtures.mjs';
import {fixture} from '../banc-r14e-synthese-forme/load-fixture.mjs';
import {emptyLedger} from '../banc-r14a-rendez-vous/appointments.mjs';
export function runPureTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const today='2026-12-16';
 const make=()=>({summary:{schema:'R14M-reservation-preview-v1',simulation:true,specialRecovery:{version:'R15D-v1'},persisted:false,activePrescription:false,exerciseClearance:false,plannedSlots:1,restDays:1,reviewDays:1},rows:['past','candidate','coach-rest','review-required','available-not-selected','unavailable','unknown','already-recorded'].map((slot,i)=>({date:new Date(Date.parse(today+'T12:00:00Z')+(i-1)*86400000).toISOString().slice(0,10),slot,status:slot==='unavailable'?'unavailable':slot==='unknown'?'unknown':'available',reasons:slot==='coach-rest'?['recent-demanding-load']:slot==='review-required'?['load-history-incomplete']:[]}))});
 const run=(p=make())=>calendarView(p,today),reject=f=>{try{f();return false}catch{return true}};
 test('repos prévisionnel distingué d’un repos réalisé',()=>{const r=run().rows[2];return r.label==='Repos prévisionnel'&&!r.actualRestVerified&&!r.restCountsAsMissed});
 test('repos expliqué par charge récente',()=>run().rows[2].explanations[0].includes('charge récente'));
 test('données insuffisantes ne deviennent pas repos',()=>run().rows[3].label==='À réexaminer');
 test('disponibilité non retenue sans pénalité',()=>run().rows[4].description.includes('pas une obligation'));
 test('indisponibilité distincte du repos',()=>run().rows[5].description.includes('ne prouve pas'));
 test('aucune durée ou intensité inventée',()=>run().rows.every(r=>r.minutes===null&&r.intensity===null));
 test('rendez-vous semestriel étiqueté prévisionnel',()=>{const p=make();p.rows[1].appointment={kind:'ftp-review',origin:'coach',requiresDayReview:true};return run(p).rows[1].label==='Réévaluation semestrielle à préparer'});
 test('réservation provisoire distincte',()=>{const p=make();p.rows[1].reservation={kind:'guided-review',origin:'coach',requiresDayReview:true};return run(p).rows[1].label==='Créneau guidé provisoire'});
 test('rendez-vous sur repos refusé',()=>{const p=make();p.rows[2].appointment={kind:'ftp-review',origin:'coach',requiresDayReview:true};return reject(()=>run(p))});
 test('motif inconnu non inventé',()=>{const p=make();p.rows[2].reasons=['fake'];return reject(()=>run(p))});
 test('compteurs incohérents refusés',()=>{const p=make();p.summary.restDays=0;return reject(()=>run(p))});
 test('dates incohérentes refusées',()=>{const p=make();p.rows[1].date='2026-12-15';return reject(()=>run(p))});
 test('lecture seule et résumé sans dates ni raisons',()=>{const p=make(),b=JSON.stringify(p),v=run(p),s=JSON.stringify(publicSummary(v));return b===JSON.stringify(p)&&!s.includes(today)&&!s.includes('charge récente')&&!v.activePrescription});
 return checks;
}
export function runTests(){
 const checks=runPureTests(),test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 test('chaîne complète explique repos après forte charge',()=>{const a=input();a.state.trend=fixture(i=>i===41?80:i%2===0?20:0);const v=previewCalendarView(a);return v.rows.some(r=>r.slot==='coach-rest'&&r.explanations.some(s=>s.includes('charge récente')))&&!v.activePrescription});
 test('chaîne complète montre rendez-vous et récupération semestrielle',()=>{const a=input();a.ledger=emptyLedger({historyVerified:true});a.assessmentReady=true;const v=previewCalendarView(a);return v.rows.some(r=>r.label==='Réévaluation semestrielle à préparer')&&v.rows.some(r=>r.explanations.some(s=>s.includes('rendez-vous semestriel')))});
 test('fatigue déclarée suspend les rendez-vous',()=>{const a=input();a.journal=journal([[0,{fatigue:'high'}]]);const v=previewCalendarView(a);return !v.rows.some(r=>r.label.includes('à préparer'))&&v.rows.some(r=>r.explanations.some(s=>s.includes('prudence')))});
 test('mode réel refusé',()=>{try{previewCalendarView({...input(),mode:'live'});return false}catch{return true}});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
