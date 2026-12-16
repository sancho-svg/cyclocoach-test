// R14A — GUIDE-01 / FTP-01: provisional recurring appointments, never exercise clearance.
const DAY=86400000,assert=(x,m)=>{if(!x)throw Error(m)},validDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(Date.parse(d+'T00:00:00Z')).toISOString().slice(0,10)===d;
const month=d=>d.slice(0,7),validMonth=m=>typeof m==='string'&&validDay(m+'-01');
const kinds=['guided','ftp-review'],states=['planned','deferred','started','completed','interrupted','non-evaluable'];
const results=['power-derived','reference-no-power'];
const reasons=['no-slot','readiness-review','history-unknown','material-unverified','rescheduled','user-unavailable','unwell','unsafe','invalid-test'];
export function sixMonthsAfter(d){
 assert(validDay(d),'invalid-date');
 const [y,m,k]=d.split('-').map(Number),end=new Date(Date.UTC(y,m-1+7,0)).getUTCDate();
 return new Date(Date.UTC(y,m-1+6,Math.min(k,end))).toISOString().slice(0,10);
}
export function emptyLedger({historyVerified=false,lastAssessment=null}={}){
 const x={schema:'R14A-appointments-v1',revision:0,historyVerified,lastAssessment,months:[]};validate(x);return x;
}
function validate(x){
 assert(x?.schema==='R14A-appointments-v1'&&Number.isSafeInteger(x.revision)&&x.revision>=0&&typeof x.historyVerified==='boolean'&&Array.isArray(x.months)&&x.months.length<=1200,'invalid-ledger');
 assert(x.lastAssessment===null||x.historyVerified&&validDay(x.lastAssessment?.date)&&results.includes(x.lastAssessment?.kind),'invalid-assessment');
 let prev='';
 for(const r of x.months){
  assert(validMonth(r.month)&&r.month>prev&&kinds.includes(r.kind)&&states.includes(r.state),'invalid-month-record');
  assert(r.date===null||validDay(r.date)&&month(r.date)===r.month,'invalid-slot-date');
  assert(r.state==='deferred'||r.date!==null,'date-required');
  assert(r.reason===null||reasons.includes(r.reason),'invalid-reason');
  assert(r.result===null||r.kind==='ftp-review'&&r.state==='completed'&&results.includes(r.result),'invalid-result');
  assert(r.kind!=='ftp-review'||r.state!=='completed'||r.result!==null,'missing-result');
  prev=r.month;
 }
 return x;
}
const clone=x=>JSON.parse(JSON.stringify(x));
function replace(x,r){
 const months=x.months.filter(a=>a.month!==r.month).concat(r).sort((a,b)=>a.month.localeCompare(b.month));
 return validate({...x,revision:x.revision+1,months});
}
const row=(m,kind,state,date=null,reason=null)=>({month:m,kind,state,date,reason,result:null});
export function previewAppointments(ledger,planning,context,{today,expectedRevision,assessmentReady=false}={}){
 validate(ledger);assert(expectedRevision===ledger.revision&&validDay(today),'stale-revision-or-date');
 assert(!ledger.lastAssessment||ledger.lastAssessment.date<=today,'future-assessment');
 assert(ledger.months.every(r=>r.month<=month(today)),'future-ledger');
 assert(planning?.schema==='R11Q-planning-preview-v1'&&planning.asOf===today&&planning.activePrescription===false&&Array.isArray(planning.rows)&&planning.rows.length<=14,'planning-not-current');
 assert(context?.schema==='R10R-training-context-v1'&&context.activePrescription===false&&['stop-and-seek-medical-help','defer-intensity-review','review-before-intensity','insufficient-context','no-reported-alert'].includes(context.caution),'invalid-context');
 const rows=planning.rows,dates=new Set();
 for(const r of rows){assert(validDay(r.date)&&!dates.has(r.date),'invalid-planning-row');dates.add(r.date)}
 const m=month(today),prior=ledger.months.find(r=>r.month===m);
 const dueDate=ledger.lastAssessment?sixMonthsAfter(ledger.lastAssessment.date):null;
 const ftpDue=ledger.historyVerified&&(!dueDate||today>=dueDate);
 const slots=rows.filter(r=>r.slot==='candidate'&&r.editable===true&&r.status==='available'&&r.date>=today&&month(r.date)===m&&r.requiresDayReview===true).map(r=>r.date).sort();
 let next=ledger,chosen=null,reason=null,kind=prior?.kind??(ftpDue&&assessmentReady?'ftp-review':'guided');
 // Already attempted or completed: no second special appointment this month.
 if(prior&&['started','completed','interrupted','non-evaluable'].includes(prior.state)){reason='already-attempted'}
 else {
  if(ftpDue&&assessmentReady)kind='ftp-review';
  if(kind==='ftp-review'&&!assessmentReady){kind='guided'}
  if(context.caution!=='no-reported-alert')reason='readiness-review';
  else if(!slots.length)reason='no-slot';
  else chosen=prior?.state==='planned'&&slots.includes(prior.date)?prior.date:slots[0];
  const r=row(m,kind,chosen?'planned':'deferred',chosen,reason);
  if(JSON.stringify(prior)!==JSON.stringify(r))next=replace(ledger,r);
 }
 const annotated=rows.map(r=>({...r,appointment:chosen===r.date?{kind,origin:'coach',replacesOrdinarySlot:true,requiresDayReview:true,protocol:null}:null}));
 return {ledger:clone(next),rows:annotated,summary:{appointment:chosen?kind:null,reason,ftpDue:ledger.historyVerified?ftpDue:null,ftpDueDate:dueDate,ftpDeferred:ftpDue&&(!chosen||kind!=='ftp-review'),plannedSlots:planning.plannedSlots,activePrescription:false,exerciseClearance:false,additionalSlots:0,datesExported:false}};
}
export function recordOutcome(ledger,{expectedRevision,month:period,date,action,result=null,reason=null}){
 validate(ledger);assert(expectedRevision===ledger.revision&&validDay(date)&&validMonth(period)&&month(date)===period,'stale-revision-or-date');
 const r=ledger.months.find(x=>x.month===period);assert(r,'no-appointment');
 let changed;
 if(action==='start'){assert(r.state==='planned'&&r.date===date&&result===null&&reason===null,'not-planned');changed={...r,state:'started'}}
 else if(action==='defer'){assert(r.state==='planned'&&date<=r.date&&reasons.includes(reason)&&result===null,'cannot-defer');changed={...r,state:'deferred',date:null,reason}}
 else if(action==='complete'){assert(r.state==='started'&&r.date===date&&reason===null&&(r.kind==='guided'?result===null:results.includes(result)),'invalid-completion');changed={...r,state:'completed',result}}
 else if(action==='interrupt'||action==='invalidate'){assert(r.state==='started'&&r.date===date&&reasons.includes(reason)&&result===null,'invalid-interruption');changed={...r,state:action==='interrupt'?'interrupted':'non-evaluable',reason}}
 else throw Error('unknown-action');
 const next=replace(ledger,changed);
 if(changed.kind==='ftp-review'&&changed.state==='completed'){
  assert(!ledger.lastAssessment||date>=ledger.lastAssessment.date,'assessment-regression');
  next.historyVerified=true;next.lastAssessment={date,kind:result};
 }
 return validate(next);
}
