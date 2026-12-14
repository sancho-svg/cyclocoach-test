import {describeSensitivity,inspectSensitivity} from './sensitivity.mjs';
import {runTests as prior} from '../banc-r7b-cadences-fines/tests.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
const DAY=86400000,BASE=1800000000000;
function report(i,{delta=1,vamDelta=60,mode='strict',shift=0,grade=5,hr=130}={}){
 const group={slope:'5–6 %',gradeCell:grade,hrCell:hr,heart:hr+2,heartSeconds:90,seconds:90,blocks:8,sampleSufficientForDisplay:true};
 return {preview:{crcVerified:true,sha256:(i+1).toString(16).padStart(64,'0'),startMs:BASE+i*DAY+shift,endMs:BASE+i*DAY+shift+360000,kind:'road'},cadences:{crcVerified:true,eligible:true,mode,strictTimerVerified:mode==='strict',summary:{groups:[{...group,cadence:'85–89',speedKmh:20,vam:1000},{...group,cadence:'90–94',speedKmh:20+delta,vam:1000+vamDelta}]}}};
}
const reports=(values,options={})=>values.map((delta,i)=>report(i,{...options,delta}));
const fit=d=>new Uint8Array(qualifiedFixture({start:1165399200+d*86400,elapsed:360,grade:5.2,edit:p=>({...p,cad:p.i<180?89:92})}));
export async function runTests(){
 const checks=(await prior()).checks.map(x=>({...x,name:'R7B témoin — '+x.name}));const check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 const rejects=async f=>{try{await f();return false}catch{return true}};
 await check('Trois dates : observation possible, sensibilité non disponible',()=>{let x=describeSensitivity(reports([1,1,1])).candidates[0];return x.sufficientForDescriptiveDisplay&&!x.sensitivityEligible&&x.speedSensitivity===null});
 await check('Quatre dates : retrait de chacune et stabilité positive',()=>{let x=describeSensitivity(reports([1,2,3,4])).candidates[0];return x.sensitivityEligible&&x.speedSensitivity.status==='positive-descriptive'&&x.speedSensitivity.median===2.5&&x.speedSensitivity.leaveOneDayRange.join(',')==='2,3'});
 await check('Signe instable après retrait d’une date',()=>{let x=describeSensitivity(reports([-2,-1,1,4])).candidates[0];return x.speedSensitivity.status==='unstable-or-small'&&x.speedSensitivity.leaveOneDayRange.join(',')==='-1,1'});
 await check('Écarts négatifs conservés',()=>describeSensitivity(reports([-1,-2,-3,-4])).candidates[0].speedSensitivity.status==='negative-descriptive');
 await check('Marge faible : aucun classement',()=>describeSensitivity(reports([.1,.1,.1,.1])).candidates[0].speedSensitivity.status==='within-pilot-margin');
 await check('Vitesse et VAM évaluées séparément',()=>{let x=describeSensitivity(reports([1,1,1,1],{vamDelta:-50})).candidates[0];return x.speedSensitivity.status==='positive-descriptive'&&x.vamSensitivity.status==='negative-descriptive'});
 await check('Date sans groupe comparable ne compte pas',()=>{let a=reports([1,1,1]);let b=report(3);b.cadences.summary.groups=[];return !describeSensitivity([...a,b]).candidates[0].sensitivityEligible});
 await check('Deux sorties le même jour ne gonflent pas la sensibilité',()=>{let a=reports([1,1,1]),b=report(0,{shift:3600000});b.preview.sha256='f'.repeat(64);return !describeSensitivity([...a,b]).candidates[0].sensitivityEligible});
 await check('Modes temporels séparés',()=>{let a=reports([1,1,1]),b=report(3,{mode:'provisional-interior'});return describeSensitivity([...a,b]).candidates.every(x=>!x.sensitivityEligible)});
 await check('Cellules de pente distinctes séparées',()=>{let a=reports([1,1,1]),b=report(3,{grade:5.5});return describeSensitivity([...a,b]).candidates.every(x=>!x.sensitivityEligible)});
 await check('FIT binaires fictifs : quatre dates, aucune cadence gagnante',async()=>{let x=await inspectSensitivity([fit(0),fit(1),fit(2),fit(3)]);return x.candidates.some(c=>c.sensitivityEligible&&c.speedSensitivity.status==='within-pilot-margin')&&x.optimalCadence===null&&!x.gridChangeAuthorized&&!x.learningEligible});
 await check('Doublons et interruption refusés',async()=>await rejects(()=>inspectSensitivity([fit(0),fit(0)]))&&await rejects(()=>inspectSensitivity([fit(0)],{active:()=>false})));
 await check('Aucune écriture ni modification des FIT',async()=>{let a=fit(0),b=a.slice();let x=await inspectSensitivity([a]);return !x.persisted&&a.every((v,i)=>v===b[i])});
 return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length};
}
