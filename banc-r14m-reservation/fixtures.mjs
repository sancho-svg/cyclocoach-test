import {now,feel,fixture} from '../banc-r14e-synthese-forme/load-fixture.mjs';
import {series,road} from '../banc-r14e-synthese-forme/performance-fixture.mjs';
import {empty,change} from '../banc-r10s-wellbeing-journal/journal.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {emptyAvailability,setAvailability,horizon} from '../banc-r11n-disponibilites/availability.mjs';
import {emptyLedger} from '../banc-r14a-rendez-vous/appointments.mjs';
 const date=localDay(now),DAY=86400000;
 export function journal(rows){let j=empty();for(const [age,p] of [...rows].sort((a,b)=>b[0]-a[0])){const t=now-age*DAY;j=change(j,{action:'save',date:localDay(t),expectedRevision:j.revision,explicit:true,feel:{...feel,...p}},t)}return j}
 export const envelope=(records)=>({records,summary:{schema:'R14I-reference-archive-v1',simulation:true,archivesVerified:2,indexVerified:true,allFitIntegrityVerified:true,primaryCountedOnce:true,readOnly:true,activeApplicationModified:false,provenanceQualifiedBeyondIntegrity:false,accepted:records.length,requested:records.length,inspected:records.length,rejected:{}}});
 export function input(){const trend=fixture(i=>i%2===0?20:0),availability=setAvailability(emptyAvailability(),{asOf:date,expectedRevision:0,explicit:true,selected:horizon(now).days.filter(d=>d.editable).map(d=>d.date)},now);return {mode:'simulation',now,state:{date,trend,report:{verified:true,contextVerified:true,historyReadOnly:true}},availability,ledger:emptyLedger({historyVerified:true,lastAssessment:{date:'2026-07-01',kind:'reference-no-power'}}),journal:journal([[0,{}]]),archive:envelope(series(road)),referenceByKind:{'road-speed':road}}}

