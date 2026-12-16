import {createGuidedRehearsal} from './rehearsal.mjs';
import {fixture} from '../banc-r14o-protocoles-guides/tests.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const make=(a=fixture(),options={})=>{const r=createGuidedRehearsal(a,options);let t=0;r.start(t);
 const step=(patch={},n={},dt=1000)=>{t+=dt;return r.step(t,{sessionId:a.sessionId,routeRevision:a.routeRevision,profileRevision:a.profile.revision,motionQualified:true,environmentQualified:true,roadExerciseClear:true,healthWarning:false,heart:{value:105,qualified:true,at:t},cadence:{value:88,qualified:true,at:t},...patch},{routeRevision:a.routeRevision,qualified:true,gpsOK:true,at:t,hold:false,rollingEvidence:{kind:'moving',timeMs:t},...n})};
 return {r,step,get t(){return t},take:()=>r.take(t),finish:m=>r.finish(m,'ended',t),advance(n){let v;for(let i=0;i<n;i++)v=step();return v}};
 };
 test('vraie phase R14P alimente affichage et consigne',()=>{const f=make(),v=f.step(),m=f.take();return v.phase==='Échauffement'&&v.target.metric==='heart'&&m?.type==='guidage'&&m.text.includes('110 pulsations')});
 test('phase suivante après durée qualifiée',()=>{const f=make();f.step();f.finish(f.take());f.advance(301);const m=f.take();return f.r.frame().phase==='Travail'&&m?.text.includes('120 à 130 pulsations')});
 test('phase obsolète annulée en lecture',()=>{const f=make();f.step();const m=f.take();f.advance(301);return f.r.voiceStatus().cancelRequested&&!f.finish(m).completed});
 test('perte capteur masque cible et annule consigne',()=>{const f=make();f.step();const m=f.take(),v=f.step({heart:null});return v.target===null&&v.navigationIndependent&&f.r.voiceStatus().cancelRequested&&!f.finish(m).completed});
 test('route incertaine sans cible ni annonce',()=>{const f=make(fixture('effort-recovery','road'));const v=f.step({roadExerciseClear:false},{qualified:false});return v.target===null&&!f.take()});
 test('navigation prioritaire',()=>{const f=make();f.step({}, {candidate:{type:'navigation',action:'offRoute',eventId:'nav',routeRevision:'demo-route'}});return f.take()?.type==='navigation'});
 test('pause exercice laisse hydratation indépendante',()=>{const f=make();f.step();f.finish(f.take());f.r.pause(f.t);for(let i=0;i<600;i++)f.step();const m=f.take();return m?.type==='hydratation'&&f.r.frame().target===null});
 test('reprise ne rattrape pas temps suspendu',()=>{const f=make();f.advance(11);f.r.pause(f.t);f.advance(10);f.r.resume(f.t);f.step();return f.r.summary().runner.qualifiedMs===10000});
 test('observation périmée masque écran et annule lecture',()=>{const f=make();f.step();const m=f.take(),v=f.r.tick(f.t+4000);return v.target===null&&f.r.voiceStatus().cancelRequested&&!f.r.finish(m,'ended',f.t+4000).completed});
 test('interruption prolongée sans reprise automatique',()=>{const f=make(fixture(),{maxHeldMs:5000});f.step();f.step({heart:null});f.advance(1);f.step({heart:null});for(let i=0;i<6;i++)f.step({heart:null});return f.r.frame().state==='interrupted'&&f.step().target===null});
 test('plafond dépassé : arrêt effort, navigation maintenue',()=>{const f=make();const v=f.step({heart:{value:141,qualified:true,at:1000}});return v.state==='interrupted'&&v.navigationIndependent&&f.take()?.type==='alerte'});
 test('horloge fractionnaire arrondie sans refus erroné',()=>{const f=make();f.step({}, {},1001);return f.take()?.type==='guidage'});
 test('aucun export des valeurs cibles ou données brutes',()=>{const f=make();f.step();const s=JSON.stringify(f.r.summary());return !s.includes('range')&&!s.includes('demo-route')&&!s.includes('"heart"')&&!f.r.summary().voiceSent});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
