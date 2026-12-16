import {reviewExecutedLoad} from './executed.mjs';
import {previewRestAwareCalendar} from './bridge.mjs';
import {input} from '../banc-r14m-reservation/fixtures.mjs';
import {fixture} from '../banc-r14e-synthese-forme/load-fixture.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const DAY=86400000;
export function runPureTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const make=(today='2026-12-28',value=30)=>{
  const t=Date.parse(today+'T12:00:00Z'),d=n=>new Date(t+n*DAY).toISOString().slice(0,10);
  const trend={rows:Array.from({length:43},(_,i)=>({date:d(i-42),closed:i<42,strictLower:i===41?value:0,strictUpper:i===41?value:0,recordedSessions:i===41?1:0}))};
  const planning={asOf:today,restModel:'R14Z-v1',simulation:true,activePrescription:false,plannedSlots:3,removedCandidates:0,rows:Array.from({length:3},(_,i)=>({date:d(i),editable:true,status:'available',slot:'candidate',decision:'session-opportunity',reasons:[]}))};
  return {mode:'simulation',planning,trend,now:t,budgets:[{date:d(-1),source:'simulation-fixture',basis:'heart-reserve-equivalent-minutes-per-day',planId:'p1',recordedBeforeDay:true,upper:20}]};
 };
 const run=(o=make())=>reviewExecutedLoad(o),reject=f=>{try{f();return false}catch{return true}};
 test('dimanche-lundi : dépassement conserve protection',()=>{const r=run();return r.rows[0].slot==='review-required'&&r.rows[1].slot==='review-required'&&r.rows[2].slot==='candidate'});
 test('changement de mois : aucun reset',()=>{const r=run(make('2027-01-01'));return r.rows[0].slot==='review-required'&&r.rows[1].slot==='review-required'});
 test('charge inférieure ne prouve pas récupération et ne crée pas séance',()=>{const r=run(make('2026-12-28',10));return r.plannedSlots===3&&!r.executedLoadReview.physiologicalRecoveryEstimated});
 test('repos déjà prescrit conservé',()=>{const a=make();a.planning.rows[0].slot='coach-rest';a.planning.plannedSlots=2;return run(a).rows[0].slot==='coach-rest'});
 test('jour indisponible reste indisponible',()=>{const a=make();a.planning.rows[0].status='unavailable';a.planning.rows[0].slot='unavailable';a.planning.plannedSlots=2;return run(a).rows[0].slot==='unavailable'});
 test('donnée non qualifiée ne devient pas zéro',()=>{const a=make();a.trend.rows[41].closed=false;a.trend.rows[41].strictLower=null;return run(a).executedLoadReview.unqualified===1&&run(a).rows[0].slot==='review-required'});
 test('incertitude chevauchant budget : réexamen sans dépassement certain',()=>{const a=make();a.trend.rows[41].strictLower=15;const r=run(a);return r.executedLoadReview.overruns===0&&r.rows[0].reasons.includes('actual-load-overlap')});
 test('budget établi après coup ou doublon refusé',()=>{const a=make();a.budgets[0].recordedBeforeDay=false;const b=make();b.budgets.push({...b.budgets[0]});return reject(()=>run(a))&&reject(()=>run(b))});
 test('absence de budget n’invente aucune charge prévue',()=>{const a=make();a.budgets=[];return run(a).plannedSlots===3});
 test('original intact, réexamen déterministe',()=>{const a=make(),s=JSON.stringify(a),r=run(a);return s===JSON.stringify(a)&&JSON.stringify(r)===JSON.stringify(run(a))});
 return checks;
}
export function runTests(){
 const checks=runPureTests(),test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 test('chaîne calendrier : budget dépassé ne peut recevoir un rendez-vous',()=>{const a=input();a.state.trend=fixture(i=>i%2===0?20:0);a.budgets=[{date:'2026-12-14',source:'simulation-fixture',basis:'heart-reserve-equivalent-minutes-per-day',planId:'p1',recordedBeforeDay:true,upper:5}];const r=previewRestAwareCalendar(a),row=r.rows.find(x=>x.date===localDay(a.now));return r.summary.executedLoadReview.overruns===1&&row.slot==='review-required'&&!row.appointment&&!row.reservation});
 test('sans budget, calendrier conserve comportement antérieur',()=>{const r=previewRestAwareCalendar(input());return r.summary.appointment==='guided'&&r.summary.executedLoadReview.overruns===0});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
