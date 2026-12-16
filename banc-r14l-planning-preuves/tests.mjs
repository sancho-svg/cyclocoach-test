import {previewEvidencePlanning} from './bridge.mjs';
import {now,feel,fixture} from '../banc-r14e-synthese-forme/load-fixture.mjs';
import {series,indoor,road} from '../banc-r14e-synthese-forme/performance-fixture.mjs';
import {empty,change} from '../banc-r10s-wellbeing-journal/journal.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {emptyAvailability,setAvailability,horizon} from '../banc-r11n-disponibilites/availability.mjs';
import {emptyLedger} from '../banc-r14a-rendez-vous/appointments.mjs';
import {planSlots} from '../banc-r11q-planning/planning.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const date=localDay(now),DAY=86400000;
 function journal(rows){let j=empty();for(const [age,p] of [...rows].sort((a,b)=>b[0]-a[0])){const t=now-age*DAY;j=change(j,{action:'save',date:localDay(t),expectedRevision:j.revision,explicit:true,feel:{...feel,...p}},t)}return j}
 const envelope=(records)=>({records,summary:{schema:'R14I-reference-archive-v1',simulation:true,archivesVerified:2,indexVerified:true,allFitIntegrityVerified:true,primaryCountedOnce:true,readOnly:true,activeApplicationModified:false,provenanceQualifiedBeyondIntegrity:false,accepted:records.length,requested:records.length,inspected:records.length,rejected:{}}});
 function input(){const trend=fixture(i=>i%2===0?20:0),availability=setAvailability(emptyAvailability(),{asOf:date,expectedRevision:0,explicit:true,selected:horizon(now).days.filter(d=>d.editable).map(d=>d.date)},now);return {mode:'simulation',now,state:{date,trend,report:{verified:true,contextVerified:true,historyReadOnly:true}},availability,ledger:emptyLedger({historyVerified:true,lastAssessment:{date:'2026-07-01',kind:'reference-no-power'}}),journal:journal([[0,{}]]),archive:envelope(series(road)),referenceByKind:{'road-speed':road}}}
 const run=(o={})=>previewEvidencePlanning({...input(),...o}),reject=f=>{try{f();return false}catch{return true}};
 test('preuves favorables : créneau guidé provisoire, pas de prescription',()=>{const r=run();return r.summary.appointment==='guided'&&r.summary.caution==='no-reported-alert'&&!r.summary.activePrescription&&!r.summary.exerciseClearance});
 test('sans capteur de puissance, référence route seule admise',()=>run().summary.appointment==='guided');
 test('fatigue répétée reporte séance spéciale',()=>run({journal:journal([[3,{fatigue:'high'}],[1,{fatigue:'high'}],[0,{}]])}).summary.appointment===null);
 test('signal de santé actuel prioritaire',()=>run({journal:journal([[0,{health:'warning'}]])}).summary.caution==='stop-and-seek-medical-help');
 test('ancienne alerte non réexaminée reporte',()=>run({journal:journal([[3,{health:'warning'}]])}).summary.caution==='defer-intensity-review');
 test('ressenti absent non inventé',()=>run({journal:empty()}).summary.appointment===null);
 test('régression observée reporte',()=>run({archive:envelope(series(road,145,135))}).summary.caution==='review-before-intensity');
 test('historique de performance absent : prudence',()=>run({archive:envelope([])}).summary.caution==='insufficient-context');
 test('FTP due mais preuves défavorables : aucune activation',()=>{const a=input();a.ledger=emptyLedger({historyVerified:true});return run({...a,assessmentReady:true,journal:journal([[0,{fatigue:'high'}]])}).summary.ftpDeferred});
 test('FTP due remplace créneau mensuel',()=>{const r=run({ledger:emptyLedger({historyVerified:true}),assessmentReady:true});return r.summary.appointment==='ftp-review'&&r.summary.additionalSlots===0&&!r.summary.exerciseClearance});
 test('planning ordinaire intact et données inchangées',()=>{const a=input(),b=JSON.stringify(a),r=previewEvidencePlanning(a),p=planSlots(a.availability,a.state.trend,now);return b===JSON.stringify(a)&&r.rows.every((x,i)=>x.slot===p.rows[i].slot)&&r.summary.plannedSlots===p.plannedSlots});
 test('contexte non vérifié ou mode réel refusés',()=>{const a=input();a.state.report.verified=false;return reject(()=>previewEvidencePlanning(a))&&reject(()=>run({mode:'live'}))});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
