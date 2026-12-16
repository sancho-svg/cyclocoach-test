import {extractRoadReference} from './extract.mjs';
import {reviewPerformance} from '../banc-r14d-performance/performance.mjs';
export function runTests(){
 const checks=[],test=(name,fn)=>{try{checks.push({name,ok:fn()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const now=Date.parse('2026-12-16T12:00:00Z'),E=631065600000,D=86400000;
 const raw=(age=1,hr=130)=>{const t=(now-age*D-E)/1000;return [{global:18,fields:{2:t,5:2,6:7,7:1800000,8:1800000}},{global:21,fields:{0:0,1:0,253:t}},{global:21,fields:{0:0,1:4,253:t+1800}},...Array.from({length:1801},(_,i)=>({global:20,fields:{253:t+i,0:Math.round((49+i*6/111194.9266)*2147483648/180),1:Math.round(.2*2147483648/180),2:2750,3:hr,4:90,5:i*600,6:6000}}))]};
 const meta=(age=1)=>({activityId:'r'+age,protocol:'reference-A',setup:'bike-A',primary:true,archiveIntegrityVerified:true,protocolAssociationVerified:true,heartSensorVerified:true,conditionsVerified:true,noDraftingConfirmed:true,surface:'dry',weather:{sourceQualified:true,activityId:'r'+age,fromMs:now-age*D+600000,toMs:now-age*D+1800000,complete:true,temperature:19,headwind:0,crosswind:1}});
 const run=(o={})=>extractRoadReference({mode:'simulation',messages:raw(),meta:meta(),startOffsetS:600,...o}),edit=fn=>{const a=raw();fn(a);return a},reject=f=>{try{f();return false}catch{return true}};
 test('séquence routière 20 minutes sans watts inventés',()=>{const r=run();return r.record?.heart===130&&Math.abs(r.record.workload-21.6)<1e-8&&r.record.trace.length===7200&&!('power' in r.record)});
 test('météo absente ou non qualifiée refusée',()=>run({meta:{...meta(),weather:null}}).reason==='weather-unqualified');
 test('météo liée à une autre date ou activité refusée',()=>run({meta:{...meta(),weather:{...meta().weather,fromMs:0}}}).record===null&&run({meta:{...meta(),weather:{...meta().weather,activityId:'other'}}}).record===null);
 test('aspiration non confirmée et chaussée mouillée refusées',()=>run({meta:{...meta(),noDraftingConfirmed:false}}).record===null&&run({meta:{...meta(),surface:'wet'}}).record===null);
 test('capteur cardiaque non qualifié refusé',()=>run({meta:{...meta(),heartSensorVerified:false}}).record===null);
 test('home-trainer et virtuel exclus',()=>[6,58].every(k=>run({messages:edit(a=>a[0].fields[6]=k)}).reason==='not-road'));
 test('lacune et doublon exclus',()=>run({messages:edit(a=>a.splice(1000,1))}).reason==='samples-incomplete'&&run({messages:edit(a=>a.splice(1000,0,a[1000]))}).reason==='time-ambiguous');
 test('altitude ou GPS manquants exclus',()=>[0,2].every(k=>run({messages:edit(a=>delete a[1000].fields[k])}).reason==='sensor-invalid'));
 test('saut GPS exclu',()=>run({messages:edit(a=>a[1000].fields[0]+=100000)}).reason==='geometry-invalid');
 test('distance déclarée incohérente refusée',()=>run({messages:edit(a=>a.filter(m=>m.global===20).forEach(m=>m.fields[5]*=2))}).reason==='distance-inconsistent');
 test('arrêt dans intervalle exclu',()=>run({messages:edit(a=>a[1000].fields[6]=0)}).reason==='sensor-invalid');
 test('chronomètre fractionnaire non promu',()=>run({messages:edit(a=>a[0].fields[8]-=500)}).reason==='clock-unqualified');
 test('liaison au comparateur R14D avec 8 séquences fictives',()=>{const records=[1,5,9,13,22,26,30,34].map((age,i)=>run({messages:raw(age,i<4?130:138),meta:meta(age)}).record);return reviewPerformance({mode:'simulation',reference:records[0],records,now}).comparison.direction==='lower-heart-rate'});
 test('sources intactes et lecture réelle interdite',()=>{const a=raw(),b=JSON.stringify(a),r=run({messages:a});return JSON.stringify(a)===b&&!r.fitIntegrityVerifiedHere&&reject(()=>run({mode:'live'}))});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
