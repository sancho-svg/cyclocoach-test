import {quantizationEnvelope,reviewTimer,inspectFiles} from './quantization.mjs';
import {runTests as prior} from '../banc-r7f-observations/tests.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
const START=1165399200;
function messages(elapsed,timer,pairs){return [{global:18,fields:{2:START,7:elapsed,8:timer}},...pairs.flatMap(([a,b])=>[{global:21,fields:{0:0,1:0,253:START+a}},{global:21,fields:{0:0,1:4,253:START+b}}])];}
export function runNewTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 check('Chronomètre strict inchangé',()=>reviewTimer(messages(100000,100000,[[0,100]])).status==='retained');
 check('Chronomètre provisoire ancien inchangé',()=>reviewTimer(messages(100000,99500,[[0,100]])).status==='retained');
 check('Stop terminal fractionnaire compatible',()=>{let m=messages(100500,100500,[[0,101]]),q=quantizationEnvelope(m);return reviewTimer(m).status==='conditional-candidate'&&q.interiorSeconds===97});
 check('Écart terminal incompatible',()=>reviewTimer(messages(100500,90000,[[0,101]])).status==='not-candidate');
 check('Six fenêtres : écart au-delà du plafond ancien mais compatible',()=>{let p=Array.from({length:6},(_,i)=>[i*20,i*20+10]);return reviewTimer(messages(120000,54500,p)).status==='conditional-candidate'});
 check('Six fenêtres : écart au-delà du modèle refusé',()=>{let p=Array.from({length:6},(_,i)=>[i*20,i*20+10]);return reviewTimer(messages(120000,53000,p)).status==='not-candidate'});
 check('Fenêtres jointives : aucun double comptage possible',()=>!quantizationEnvelope(messages(22000,21500,[[0,10],[10,20]])).compatible);
 check('Chronomètre sans événement refusé',()=>reviewTimer(messages(100000,90000,[])).status==='not-candidate');
 check('Événement hors séance refusé',()=>reviewTimer(messages(100500,90000,[[0,102]])).status==='not-candidate');
 check('Fenêtre sans intérieur : pas de promotion',()=>!quantizationEnvelope(messages(3500,3500,[[0,4]])).compatible);
 check('Chronologie inversée refusée',()=>reviewTimer(messages(100000,50000,[[30,50],[10,40]])).status==='not-candidate');
 check('Démarrage à la dernière seconde fractionnaire refusé',()=>!quantizationEnvelope(messages(100500,100000,[[0,100],[101,101]])).compatible);
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...runNewTests()];try{const b=qualifiedFixture({elapsed:100.5,timer:100.5,windows:[[0,101]]});const r=await inspectFiles([{size:b.byteLength,arrayBuffer:async()=>b.slice(0)}]);checks.push({name:'FIT binaire fractionnaire : candidat sans promotion',ok:r.outcomes['conditional-candidate']===1&&!r.clockPromotionAuthorized&&!r.learningEligible&&!r.persisted});}catch(e){checks.push({name:'FIT binaire fractionnaire : candidat sans promotion',ok:false,error:String(e)})}return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
