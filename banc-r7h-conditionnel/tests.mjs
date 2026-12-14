import {conditionalGate,result,inspectFiles} from './conditional.mjs';
import {runTests as prior} from '../banc-r7g-chrono/tests.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
const START=1165399200;
function messages(elapsed,timer,pairs){return [{global:18,fields:{2:START,7:elapsed,8:timer}},...pairs.flatMap(([a,b])=>[{global:21,fields:{0:0,1:0,253:START+a}},{global:21,fields:{0:0,1:4,253:START+b}}])];}
export function runNewTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 check('Strict conservé, exclu du scénario conditionnel',()=>{let x=conditionalGate(messages(100000,100000,[[0,100]]));return x.original.strict&&!x.conditional&&!x.candidate});
 check('Provisoire revérifié selon le modèle commun',()=>{let x=conditionalGate(messages(100000,99500,[[0,100]]));return x.original.mode==='provisional-interior'&&x.conditional?.reason==='conditional-bin-model'&&!x.candidate});
 check('Candidat fractionnaire isolé, statut original intact',()=>{let x=conditionalGate(messages(100500,100500,[[0,101]]));return x.original.mode==='declared-only'&&x.candidate&&x.conditional?.strict===false&&x.conditional.windows[0][0]===START+2&&x.conditional.windows[0][1]===START+99});
 check('Écart incompatible non récupéré',()=>!conditionalGate(messages(100500,90000,[[0,101]])).conditional);
 check('Absence événements non récupérée',()=>!conditionalGate(messages(100000,90000,[])).conditional);
 check('Scénarios sans promotion ni apprentissage',()=>{let r=result({files:9},{files:4},{files:9});return !r.clockPromotionAuthorized&&!r.learningEligible&&!r.gridChangeAuthorized&&!r.persisted});
 check('Candidats hors du lot refusés',()=>{try{result({files:9},{files:5},{files:4});return false}catch{return true}});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...runNewTests()];try{
 const opts=[{elapsed:360,timer:360},{elapsed:360,timer:359.5},{elapsed:360.5,timer:360.5,windows:[[0,361]]},{elapsed:360,timer:300,events:false}];
 const files=opts.map((o,i)=>{const b=qualifiedFixture({start:START+i*86400,grade:5.2,cad:90,...o});return {size:b.byteLength,arrayBuffer:async()=>b.slice(0)}});
 const r=await inspectFiles(files);checks.push({name:'FIT binaires : trois scénarios distincts',ok:r.baseline.files===4&&r.candidatesOnly.files===1&&r.conditionalPool.files===2&&r.candidatesOnly.filesWithCoarseObservations===1&&!r.clockPromotionAuthorized&&!JSON.stringify(r).includes('sha256')});
 const empty=await inspectFiles([files[0]]);checks.push({name:'Aucun candidat : scénario vide valide',ok:empty.candidatesOnly.files===0&&empty.conditionalPool.files===0&&empty.baseline.files===1});
 }catch(e){checks.push({name:'FIT binaires : trois scénarios distincts',ok:false,error:String(e)});checks.push({name:'Aucun candidat : scénario vide valide',ok:false});}return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
