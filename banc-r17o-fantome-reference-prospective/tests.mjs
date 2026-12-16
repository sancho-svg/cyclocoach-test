import {createReferenceRecorder,publicSummary} from './recorder.mjs';
const p=(i,patch={})=>({monoMs:i*1000,wallMs:1770000000000+i*1000,lat:49+i*6/111194.9266,lon:.2,accuracy:2,...patch});
const make=()=>{const r=createReferenceRecorder({mode:'simulation',activityKind:'ordinary-road'});r.start(p(0),{explicit:true});return r};
const run=(edit=x=>x,flag=null)=>{const r=make();for(let i=1;i<=200;i++){const x=edit(p(i),i);if(x)r.observe(x);if(i===100&&flag)r.flag(flag)}return r.finish(p(200),{explicit:true})};
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 test('sortie ordinaire continue : candidat fictif',()=>{const r=run();return r.status==='fixture-candidate'&&r.trace.points.length===201&&r.trace.durationMs===200000&&!r.primaryFitBound});
 test('aucun entraînement supplémentaire prescrit',()=>{const r=run();return r.ordinaryRidePreserved&&!r.activePrescription});
 test('arrêt nécessaire ne donne pas une référence sans pause',()=>run(x=>x,'forced-stop').reasons.includes('forced-stop'));
 test('pause manuelle conservée',()=>run(x=>x,'manual-pause').status==='not-qualified');
 test('GPS perdu : aucune coordonnée inventée',()=>{const r=run((x,i)=>i===80?{...x,accuracy:50}:x);return r.trace===null&&r.reasons.includes('gps-unqualified')});
 test('lacune temporelle refuse le rejeu',()=>run((x,i)=>i>=80&&i<=90?null:x).reasons.includes('observation-gap'));
 test('recul de l’horloge refuse la référence',()=>run((x,i)=>i===80?{...x,monoMs:79000}:x).reasons.includes('nonmonotonic-clock'));
 test('horloges divergentes refusées',()=>run((x,i)=>i===80?{...x,wallMs:x.wallMs+5000}:x).reasons.includes('clock-divergent'));
 test('immobilité observée ne passe pas inaperçue',()=>run((x,i)=>i>=80&&i<=92?{...x,lat:p(80).lat}:x).reasons.includes('possible-stop'));
 test('interruption navigateur conservée',()=>run(x=>x,'browser-hidden').status==='not-qualified');
 test('pas de référence si départ ou fin implicite',()=>reject(()=>createReferenceRecorder({mode:'simulation',activityKind:'ordinary-road'}).start(p(0)))&&reject(()=>make().finish(p(1))));
 test('mode réel non activé',()=>reject(()=>createReferenceRecorder({mode:'live',activityKind:'ordinary-road'})));
 test('diagnostic sans coordonnées ni valeurs privées',()=>{const r=publicSummary(run());return !Object.hasOwn(r,'trace')&&!r.privateValuesExported});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
