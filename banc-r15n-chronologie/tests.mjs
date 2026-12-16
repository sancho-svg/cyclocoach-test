import {qualifyTiming,compareQualifiedDay,publicSummary} from './timing.mjs';
const at=s=>Date.parse('2026-12-16T'+s+'Z');
function make(){const recordedAt=at('07:00:00'),start=at('09:00:00');return {mode:'simulation',now:Date.parse('2026-12-17T12:00:00Z'),record:{source:'simulation-fixture',basis:'heart-reserve-equivalent-minutes-per-day',planId:'p1',recordedAt,recordedBeforeDay:false,date:'2026-12-16',upper:40},dayRow:{date:'2026-12-16',closed:true,recordedSessions:1,strictLower:45,strictUpper:48},evidence:{source:'simulation-fixture',date:'2026-12-16',planId:'p1',recordedAt,inventoryComplete:true,startLogRead:true,startEventAt:start,matchedActivityId:'a1',intervals:[{id:'a1',start,end:at('10:30:00')}]}}}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const run=(a=make())=>compareQualifiedDay(a);
 test('budget du jour précédant le départ et toutes les activités',()=>run().status==='above-budget'&&run().timing.fixtureTimingQualified);
 test('charge inférieure sans rattrapage',()=>{const a=make();a.dayRow.strictLower=10;a.dayRow.strictUpper=20;const r=run(a);return r.status==='below-budget'&&!r.catchUpRecommended&&!r.recoveryEstimated});
 test('incertitude chevauchant plafond',()=>{const a=make();a.dayRow.strictLower=35;return run(a).status==='overlap-budget'});
 test('égalité du plafond',()=>{const a=make();a.dayRow.strictLower=a.dayRow.strictUpper=40;return run(a).status==='at-budget'});
 test('absence de journal de départ',()=>{const a=make();a.evidence.startLogRead=false;return run(a).status==='unqualified'});
 test('jour non clos',()=>{const a=make();a.dayRow.closed=false;return run(a).status==='unqualified'});
 test('inventaire partiel',()=>{const a=make();a.evidence.inventoryComplete=false;return run(a).status==='unqualified'});
 test('compte des activités divergent',()=>{const a=make();a.dayRow.recordedSessions=2;return run(a).status==='unqualified'});
 test('activité antérieure à prescription bloque comparaison du total',()=>{const a=make();a.dayRow.recordedSessions=2;a.evidence.intervals.push({id:'a0',start:at('06:00:00'),end:at('06:30:00')});return run(a).status==='unqualified'});
 test('égalité temporelle ne prouve pas antériorité',()=>{const a=make();a.record.recordedAt=a.evidence.recordedAt=a.evidence.startEventAt;return run(a).status==='unqualified'});
 test('horloge départ divergente',()=>{const a=make();a.evidence.startEventAt+=1000;return run(a).status==='unqualified'});
 test('identifiant du plan divergent refusé',()=>{const a=make();a.evidence.planId='p2';return reject(()=>run(a))});
 test('activité dupliquée refusée',()=>{const a=make();a.evidence.intervals.push({...a.evidence.intervals[0]});return reject(()=>run(a))});
 test('données sources intactes et résumé sans dates',()=>{const a=make(),s=JSON.stringify(a),r=run(a);return s===JSON.stringify(a)&&!JSON.stringify(publicSummary(r)).includes('2026')&&!r.timing.clockProofEstablished});
 test('mode réel refusé',()=>reject(()=>run({...make(),mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
