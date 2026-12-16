import {createGuidedRunner} from './runner.mjs';
import {fixture} from '../banc-r14o-protocoles-guides/tests.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const make=(input=fixture(),options={})=>{const r=createGuidedRunner(input,options);let t=0;r.start(t);const sample=(o={})=>({sessionId:input.sessionId,routeRevision:input.routeRevision,profileRevision:input.profile.revision,motionQualified:true,environmentQualified:true,roadExerciseClear:true,healthWarning:false,heart:{value:105,qualified:true,at:t},cadence:{value:88,qualified:true,at:t},...o});return {r,step:(o={},dt=1000)=>{t+=dt;return r.step(t,sample(o))},get t(){return t},advance(n,o={}){let v;for(let i=0;i<n;i++)v=this.step(o);return v}}};
 const reject=f=>{try{f();return false}catch{return true}};
 test('démarrage exige preuves avant comptage',()=>{const f=make();f.step();return f.r.summary().qualifiedMs===0&&f.step().elapsedS===1});
 test('échauffement passe au travail après durée qualifiée',()=>{const f=make();const v=f.advance(301);return v.phase.role==='work'&&v.state==='held'&&v.elapsedS===300});
 test('enchaînement complet sans son ni navigation arrêtée',()=>{const f=make();let v;for(let i=0;i<1500;i++){v=f.step();if(v.state==='completed')break}return v.state==='completed'&&v.navigationIndependent&&f.r.summary().qualifiedMs===1080000&&!f.r.summary().voiceSent});
 test('pause et reprise sans rattrapage',()=>{const f=make();f.advance(11);f.r.pause(f.t);f.step({},60000);f.r.resume(f.t);f.step();return f.r.summary().qualifiedMs===10000&&f.step().elapsedS===11});
 test('perte cardiaque gèle le temps',()=>{const f=make();f.advance(11);const v=f.step({heart:null});return v.state==='held'&&v.elapsedS===10&&v.reason==='measure-unqualified'});
 test('capteur ancien non utilisé',()=>{const f=make();f.advance(11);return f.step({heart:{value:105,qualified:true,at:0}}).state==='held'});
 test('cadence manquante en phase cadence interdit progression',()=>{const f=make(fixture('progressive-cadence'));f.advance(301);return f.step({cadence:null}).reason==='measure-unqualified'});
 test('incertitude routière gèle exercice mais conserve navigation',()=>{const f=make(fixture('effort-recovery','road'));f.advance(11);const v=f.step({roadExerciseClear:false});return v.state==='held'&&v.elapsedS===10&&v.navigationIndependent});
 test('arrêt de déplacement ne compte pas',()=>{const f=make();f.advance(11);return f.step({motionQualified:false}).elapsedS===10});
 test('trou horloge sans interpolation',()=>{const f=make();f.advance(11);return f.step({},9000).reason==='clock-gap'&&f.r.summary().qualifiedMs===10000});
 test('plafond FC interrompt sans reprise automatique',()=>{const f=make();const v=f.step({heart:{value:141,qualified:true,at:1000}});return v.state==='interrupted'&&v.phase===null&&reject(()=>f.step())});
 test('alerte de santé interrompt même en pause',()=>{const f=make();f.r.pause(f.t);return f.step({healthWarning:true}).reason==='health-warning'});
 test('révision profil ou parcours modifiée interrompt',()=>{const f=make();return f.step({routeRevision:'other'}).reason==='reference-changed'});
 test('récupération insuffisante : prolongation puis retour au calme',()=>{const f=make(fixture(),{maxRecoveryExtensionS:3});f.advance(301);f.advance(121);let v;for(let i=0;i<125;i++){v=f.step({heart:{value:120,qualified:true,at:f.t+1000}});if(v.phase?.role==='cooldown')break}return v.phase?.role==='cooldown'&&f.r.summary().extensionMs===3000&&f.r.summary().skippedPhases===2});
 test('pas de marge pour prolonger : retour au calme direct',()=>{const a=fixture();a.profile.budgetS=1080;const f=make(a);f.advance(301);f.advance(121);let v;for(let i=0;i<121;i++)v=f.step({heart:{value:120,qualified:true,at:f.t+1000}});return v.phase?.role==='cooldown'&&f.r.summary().extensionMs===0});
 test('arrêt volontaire irréversible',()=>{const f=make();return f.r.stop().state==='interrupted'&&reject(()=>f.r.resume(f.t))});
 test('horloge non monotone refusée',()=>{const f=make();return reject(()=>f.r.step(0,{}))});
 test('aucune mesure brute dans diagnostic',()=>{const f=make();f.advance(11);const j=JSON.stringify(f.r.summary());return !j.includes('"heart"')&&!j.includes('"cadence"')&&!j.includes('demo-route')});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
