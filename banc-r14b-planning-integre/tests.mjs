import {reviewRecurringPlanning} from './bridge.mjs';
import {emptyAvailability,setAvailability,horizon} from '../banc-r11n-disponibilites/availability.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {planSlots} from '../banc-r11q-planning/planning.mjs';
import {emptyLedger,recordOutcome} from '../banc-r14a-rendez-vous/appointments.mjs';
export function runTests(){
 const checks=[],test=(name,fn)=>{try{checks.push({name,ok:fn()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const now=Date.parse('2026-12-16T12:00:00Z'),DAY=86400000,today=localDay(now),regular=[2,4,6,9,11,13,16,18,20,23,25,27];
 const fixture=(at=now,selected=null,offsets=regular)=>{
  const date=localDay(at),day=Date.parse(date+'T00:00:00Z');
  const trend={schema:'R10N-local-trends-v1',zone:'Europe/Paris',cyclingOnly:true,modelConditional:true,imputed:false,activePrescription:false,confirmedDays:42,rows:Array.from({length:43},(_,i)=>({date:new Date(day+(i-42)*DAY).toISOString().slice(0,10),status:i===42?'today-open':offsets.includes(42-i)?'confirmed-cycling':'confirmed-no-cycling',closed:i!==42,recordedSessions:offsets.includes(42-i)?1:0})),periods:Object.fromEntries([['recent',7],['medium',28],['long',42],['previous35',35]].map(([k,n])=>[k,{days:n,confirmedDays:n,recordedDays:2,meanLower:2,meanUpper:3,recordedLower:2*n,recordedUpper:3*n}])),comparison35:{direction:'equal',differenceLower:0,differenceUpper:0}};
  const available=setAvailability(emptyAvailability(),{asOf:date,expectedRevision:0,explicit:true,selected:selected??horizon(at).days.filter(d=>d.editable).map(d=>d.date)},at);
  return {mode:'simulation',now:at,state:{date,trend,report:{verified:true,contextVerified:true,historyReadOnly:true}},availability:available,ledger:emptyLedger({historyVerified:true,lastAssessment:{date:'2026-07-01',kind:'reference-no-power'}}),feel:{fatigue:'low',legs:'fresh',sleep:'good',stress:'low',health:'usual'}};
 };
 const run=(o={})=>reviewRecurringPlanning({...fixture(),...o}),reject=f=>{try{f();return false}catch{return true}};
 test('véritable R11Q conserve tous les créneaux, dates et plafonds',()=>{const f=fixture(),p=planSlots(f.availability,f.state.trend,f.now),r=reviewRecurringPlanning(f);return p.plannedSlots>0&&r.rows.filter(x=>x.appointment).length===1&&r.rows.every((x,i)=>x.slot===p.rows[i].slot&&x.date===p.rows[i].date)&&r.summary.plannedSlots===p.plannedSlots&&r.summary.weeklyCap===p.weeklyCap});
 test('une séance autonome dans le planning sans choix du cycliste',()=>{const r=run();return r.summary.appointment==='guided'&&r.rows.find(x=>x.appointment).appointment.origin==='coach'});
 test('contexte non vérifié refusé',()=>{const f=fixture();f.state.report.verified=false;return reject(()=>reviewRecurringPlanning(f))});
 test('contexte ancien refusé',()=>{const f=fixture();f.state.date='2026-12-15';return reject(()=>reviewRecurringPlanning(f))});
 test('vrai moteur R10R réagit à fatigue et douleur',()=>{const f=fixture(),a=run({feel:{...f.feel,fatigue:'high'}}),b=run({feel:{...f.feel,legs:'pain'}});return a.summary.appointment===null&&b.summary.appointment===null&&a.summary.contextCaution==='defer-intensity-review'});
 test('aucun jour sélectionné, aucun ajout',()=>{const r=reviewRecurringPlanning(fixture(now,[]));return !r.summary.plannedSlots&&!r.summary.appointment});
 test('minuit Paris et échéance FTP',()=>{const f=fixture(Date.parse('2026-12-31T23:15:00Z'));const r=reviewRecurringPlanning({...f,assessmentReady:true});return f.state.date==='2027-01-01'&&r.summary.appointment==='ftp-review'});
 test('après test terminé pas de nouvelle séance spéciale ce mois',()=>{const f=fixture(),r=reviewRecurringPlanning(f),a=r.ledger.months[0],l=recordOutcome(r.ledger,{expectedRevision:r.ledger.revision,month:a.month,date:a.date,action:'start'}),end=recordOutcome(l,{expectedRevision:l.revision,month:a.month,date:a.date,action:'complete'});return reviewRecurringPlanning({...f,ledger:end}).summary.appointment===null});
 test('aucune écriture ni modification des sources',()=>{const f=fixture(),before=JSON.stringify(f),r=reviewRecurringPlanning(f);return before===JSON.stringify(f)&&!r.summary.persisted&&!r.summary.activePrescription&&!r.summary.exerciseClearance});
 test('mode réel refusé',()=>reject(()=>run({mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
