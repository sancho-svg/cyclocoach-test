import {reviewPerformance} from './performance.mjs';
export function runTests(){
 const checks=[],test=(name,fn)=>{try{checks.push({name,ok:fn()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const now=Date.parse('2026-12-16T12:00:00Z'),DAY=86400000;
 const trace={length:4000,coverage:1,samples:Array.from({length:201},(_,i)=>({lat:49+i*20/111195,lon:.2}))};
 const indoor={kind:'indoor-power',protocol:'steady-20min',setup:'bike-A',durationS:1200,cadence:90,temperature:19,workload:150,powerDevice:'meter-A'};
 const road={...indoor,kind:'road-speed',workload:20,trace,headwind:0,crosswind:1,surface:'dry'};
 const record=(age,heart,ref=indoor,extra={})=>({...ref,activityId:'r'+age,at:now-age*DAY,heart,primary:true,quality:'strict',continuous:true,steady:true,coverage:1,heartSensorVerified:true,conditionsVerified:true,powerMeasured:true,calibrationVerified:true,noDraftingConfirmed:true,...extra});
 const series=(ref=indoor,a=130,b=138)=>[1,5,9,13,22,26,30,34].map((x,i)=>record(x,i<4?a:b,ref));
 const run=(records=series(),reference=indoor,mode='simulation')=>reviewPerformance({mode,reference,records,now}),reject=f=>{try{f();return false}catch{return true}};
 test('quatre journées indépendantes par période',()=>{const r=run();return r.coverage.recentDays===4&&r.coverage.priorDays===4&&r.comparison.direction==='lower-heart-rate'&&r.comparison.delta===-8});
 test('FC plus élevée à charge comparable, pas diagnostic fatigue',()=>{const r=run(series(indoor,145,135));return r.comparison.direction==='higher-heart-rate'&&!r.fitnessEstimated});
 test('variation faible dans marge pilote',()=>run(series(indoor,137,138)).comparison.direction==='within-pilot-margin');
 test('un seul jour exceptionnel ne suffit pas',()=>{const a=series();a[1].heart=139;a[2].heart=139;a[3].heart=139;return run(a).comparison.direction==='within-pilot-margin'});
 test('sorties multiples même date ne gonflent pas preuves',()=>{const a=series().filter(x=>x.activityId!=='r13');a.push({...a[0],activityId:'extra'});return run(a).comparison.direction==='insufficient'});
 test('identifiant dupliqué refusé',()=>{const a=series();return reject(()=>run([...a,a[0]]))});
 test('puissance non mesurée et appareil différent refusés',()=>{const a=series();a[0].powerMeasured=false;a[1].powerDevice='other';return run(a).coverage.rejected.quality===2});
 test('température non comparable exclue',()=>{const a=series();a[0].temperature=26;return run(a).coverage.rejected.conditions===1});
 test('charge différente exclue',()=>{const a=series();a[0].workload=170;return run(a).coverage.rejected.workload===1});
 test('cadence et durée divergentes exclues',()=>{const a=series();a[0].cadence=105;a[1].durationS=1400;return run(a).coverage.rejected.protocol===2});
 test('route similaire même sens avec conditions documentées',()=>run(series(road),road).comparison.direction==='lower-heart-rate');
 test('route inverse refusée',()=>{const a=series(road);a[0].trace={...trace,samples:[...trace.samples].reverse()};return run(a,road).coverage.rejected.route===1});
 test('vent ou aspiration non comparables',()=>{const a=series(road);a[0].headwind=5;a[1].noDraftingConfirmed=false;return run(a,road).coverage.rejected.conditions===2});
 test('aujourd’hui et ancien historique exclus',()=>{const r=run([...series(),record(0,120),record(64,120)]);return r.coverage.rejected.outside===2});
 test('preuve provisoire et pauses exclues',()=>{const a=series();a[0].quality='conditional-candidate';a[1].continuous=false;return run(a).coverage.rejected.quality===2});
 test('aucune modification ou extrapolation',()=>{const a=series(),s=JSON.stringify(a),r=run(a);return s===JSON.stringify(a)&&!r.physiologicalImprovementProven&&!r.activePrescription&&!r.automaticGridChange&&!r.coordinatesExported&&reject(()=>run(a,indoor,'live'))});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
