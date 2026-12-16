import {examineConsecutiveDays} from '../banc-r15q-espacement-adaptatif/spacing.mjs';
import {input,journal} from '../banc-r14m-reservation/fixtures.mjs';
import {fixture} from '../banc-r14e-synthese-forme/load-fixture.mjs';
import {setAvailability} from '../banc-r11n-disponibilites/availability.mjs';
import {emptyLedger} from '../banc-r14a-rendez-vous/appointments.mjs';
function make(){
 const a=input(),date='2026-12-16',dates=['2026-12-16','2026-12-17','2026-12-18'],low=new Set([16,17,18,25,26,27]);
 a.state.trend=fixture(i=>i>=39?0:low.has(i)?10:i%2===0?20:0);
 a.journal=journal([25,24,23,16,15,14,0].map(n=>[n,{}]));
 a.ledger={...emptyLedger({historyVerified:true,lastAssessment:{date:'2026-07-01',kind:'reference-no-power'}}),revision:1,months:[{month:'2026-12',kind:'guided',state:'completed',date:'2026-12-01',reason:null,result:null}]};
 a.availability=setAvailability(a.availability,{asOf:date,expectedRevision:a.availability.revision,explicit:true,selected:dates},a.now);
 return {mode:'simulation',input:a,forecast:dates.map((date,i)=>({date,planId:'p'+i,source:'simulation-fixture',basis:'heart-reserve-equivalent-minutes-per-day',upper:8,intensity:'easy'}))};
}
import {reassessAlternative,publicSummary} from './daily.mjs';
import {change} from '../banc-r10s-wellbeing-journal/journal.mjs';
import {feel} from '../banc-r14e-synthese-forme/load-fixture.mjs';
const DAY=86400000;
function next(previous,{age=1,load=8,missing=false,fresh=true}={}){
 const a=structuredClone(previous.input);a.now+=age*DAY;
 const d=new Date(a.now).toISOString().slice(0,10),old=a.state.trend;
 const f=fixture(i=>i<42-age?(old.rows[i+age].strictLower??0):i<42?load:0,missing?[41]:[]);
 for(const r of f.rows)r.date=new Date(Date.parse(r.date+'T00:00:00Z')+age*DAY).toISOString().slice(0,10);
 a.state={...a.state,date:d,trend:f};
 if(fresh)a.journal=change(a.journal,{action:'save',date:d,expectedRevision:a.journal.revision,explicit:true,feel},a.now);
 return a;
}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const run=(p=make(),c=next(p))=>reassessAlternative({mode:'simulation',previous:p,current:c});
 test('réexamen le même jour avec données actuelles',()=>{const p=make(),c=structuredClone(p.input);c.now+=1000;return run(p,c).status==='alternative-only'});
 test('jour suivant : aucune récupération ni prescription automatiquement validée',()=>{const r=run();return r.elapsed.length===1&&r.elapsed[0].status==='within-ceiling'&&!r.futureRecoveryInferred&&!r.activePrescription});
 test('dépassement du budget la veille suspend alternative',()=>{const p=make(),r=run(p,next(p,{load:30}));return r.reason==='elapsed-load-needs-review'&&r.alternative===null});
 test('jour non clos impose réexamen',()=>{const p=make();return run(p,next(p,{missing:true})).reason==='elapsed-load-needs-review'});
 test('absence de sortie confirmée ne déclenche pas rattrapage',()=>{const p=make(),r=run(p,next(p,{load:0}));return r.reason==='sequence-changed-no-catch-up'&&!r.catchUpRecommended});
 test('ressenti de la veille ne vaut pas ressenti actuel',()=>{const p=make();return run(p,next(p,{fresh:false})).reason==='fresh-context-required'});
 test('alternative passée ne se reporte pas',()=>{const p=make();return run(p,next(p,{age:3})).reason==='alternative-expired'});
 test('nouveau signal de fatigue bloque même jour',()=>{const p=make(),c=structuredClone(p.input);c.now+=1000;c.journal=change(c.journal,{action:'save',date:'2026-12-16',expectedRevision:c.journal.revision,explicit:true,feel:{...feel,fatigue:'high'}},c.now);return run(p,c).alternative===null});
 test('nouvelle indisponibilité bloque même jour',()=>{const p=make(),c=structuredClone(p.input);c.now+=1000;c.availability=setAvailability(c.availability,{asOf:'2026-12-16',expectedRevision:c.availability.revision,explicit:true,selected:['2026-12-17','2026-12-18']},c.now);return run(p,c).reason==='calendar-protection'});
 test('horloge non avancée refusée',()=>{const p=make();return reject(()=>run(p,p.input))});
 test('données sources intactes et résumé sans dates',()=>{const p=make(),c=next(p),s=JSON.stringify([p,c]),r=run(p,c);return s===JSON.stringify([p,c])&&!JSON.stringify(publicSummary(r)).includes('2026')});
 test('mode réel refusé',()=>{const p=make();return reject(()=>reassessAlternative({mode:'live',previous:p,current:next(p)}))});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
