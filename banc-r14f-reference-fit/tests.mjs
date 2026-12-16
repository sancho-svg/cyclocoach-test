import {extractIndoorReference} from './extract.mjs';
import {reviewPerformance} from '../banc-r14d-performance/performance.mjs';
import {indoor} from '../banc-r14e-synthese-forme/performance-fixture.mjs';
export function runTests(){
 const checks=[],test=(name,fn)=>{try{checks.push({name,ok:fn()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const now=Date.parse('2026-12-16T12:00:00Z'),epoch=631065600000,DAY=86400000;
 const meta={activityId:'r1',protocol:indoor.protocol,setup:indoor.setup,powerDevice:indoor.powerDevice,temperature:19,primary:true,archiveIntegrityVerified:true,protocolAssociationVerified:true,heartSensorVerified:true,powerMeasured:true,calibrationVerified:true,conditionsVerified:true};
 function messages(age=1,hr=130){
  const t=(now-age*DAY-epoch)/1000;return [{global:18,fields:{2:t,5:2,6:6,7:1800000,8:1800000}},{global:21,fields:{0:0,1:0,253:t}},{global:21,fields:{0:0,1:4,253:t+1800}},...Array.from({length:1801},(_,i)=>({global:20,fields:{253:t+i,3:hr,4:90,7:150}}))];
 }
 const run=(o={})=>extractIndoorReference({mode:'simulation',messages:messages(),meta,startOffsetS:600,...o});
 const edit=f=>{const a=messages();f(a);return a};
 const reject=f=>{try{f();return false}catch{return true}};
 test('intervalle exact 20 min, moyenne des deux extrémités',()=>{const r=run();return r.record?.heart===130&&r.record.cadence===90&&r.record.workload===150&&r.record.coverage===1});
 test('provenance non établie exclue',()=>run({meta:{...meta,calibrationVerified:false}}).reason==='provenance-unconfirmed'&&run({meta:{...meta,protocolAssociationVerified:false}}).record===null);
 test('route et activité virtuelle non assimilées à home-trainer',()=>[7,58].every(k=>run({messages:edit(a=>a[0].fields[6]=k)}).reason==='not-indoor'));
 test('horloge fractionnaire non promue strict',()=>run({messages:edit(a=>a[0].fields[8]-=500)}).reason==='clock-unqualified');
 test('pause et échauffement discontinu refusés',()=>run({messages:edit(a=>{const t=a[0].fields[2];a[0].fields[8]-=1000;a.splice(2,0,{global:21,fields:{0:0,1:1,253:t+300}},{global:21,fields:{0:0,1:0,253:t+301}})})}).reason==='clock-unqualified');
 test('lacune dans intervalle non interpolée',()=>run({messages:edit(a=>a.splice(1000,1))}).reason==='samples-incomplete');
 test('doublon refusé',()=>run({messages:edit(a=>a.splice(1000,0,a[1000]))}).reason==='time-ambiguous');
 test('puissance manquante ou zéro non remplacée',()=>[undefined,0].every(v=>run({messages:edit(a=>a[1000].fields[7]=v)}).reason==='sensor-invalid'));
 test('variation de puissance refuse séquence non stable',()=>run({messages:edit(a=>a.slice(900,1020).forEach(m=>m.fields[7]=180))}).reason==='workload-unstable');
 test('aucun intervalle choisi automatiquement au meilleur résultat',()=>reject(()=>run({startOffsetS:undefined}))&&reject(()=>run({startOffsetS:0})));
 test('vraie liaison à R14D sur huit jeux de messages FIT fictifs',()=>{const records=[1,5,9,13,22,26,30,34].map((age,i)=>run({messages:messages(age,i<4?130:138),meta:{...meta,activityId:'r'+age}}).record);return reviewPerformance({mode:'simulation',reference:indoor,records,now}).comparison.direction==='lower-heart-rate'});
 test('sources intactes et pas de CRC prétendument recalculé',()=>{const m=messages(),b=JSON.stringify(m),r=run({messages:m});return JSON.stringify(m)===b&&!r.fitIntegrityVerifiedHere&&reject(()=>run({mode:'live'}))});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
