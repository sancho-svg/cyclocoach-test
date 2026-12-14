import {inspectFineRepeatability,describeFine} from './repeatability.mjs';
import {compareFineCadences} from './cohorts.mjs';
import {runTests as prior} from '../banc-r7-cadences/tests.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
const START=1165399200,DAY=86400;
const fit=(d=0,opts={})=>new Uint8Array(qualifiedFixture({start:START+d*DAY,elapsed:360,grade:5.2,edit:p=>({...p,cad:p.i<180?89:92}),...opts}));
const rows=(n,grade=5.2,hr=132,cad=90)=>Array.from({length:n+1},(_,i)=>({time:i,distance:i*6,alt:100+i*6*grade/100,hr:typeof hr==='function'?hr(i):hr,cadence:cad}));
function report(d=0,{gradeA=5,gradeB=5,heartA=130,heartB=130,mode='strict'}={}){return {preview:{crcVerified:true,sha256:(d+1).toString(16).padStart(64,'0'),startMs:1800000000000+d*86400000,endMs:1800000360000+d*86400000,kind:'road'},cadences:{crcVerified:true,eligible:true,mode,strictTimerVerified:mode==='strict',summary:{groups:[{slope:'5–6 %',cadence:'85–89',gradeCell:gradeA,hrCell:heartA,heart:heartA+2,heartSeconds:90,seconds:90,blocks:8,speedKmh:20,vam:1000,sampleSufficientForDisplay:true},{slope:'5–6 %',cadence:'90–94',gradeCell:gradeB,hrCell:heartB,heart:heartB+2,heartSeconds:90,seconds:90,blocks:8,speedKmh:22,vam:1100,sampleSufficientForDisplay:true}]}}};}
export async function runTests(){const checks=(await prior()).checks.map(x=>({...x,name:'R7 témoin — '+x.name}));const check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e)})}};const rejects=async f=>{try{await f();return false}catch{return true}};
 await check('Cellule de pente de 0,5 point et FC de 5 bpm',()=>{let g=compareFineCadences(rows(90),[[0,90]],90).groups[0];return g.gradeCell===5&&g.hrCell===130&&g.heartSeconds===g.seconds});
 await check('FC oscillant entre cellules : bloc exclu',()=>compareFineCadences(rows(90,5.2,i=>i%2?134:135),[[0,90]],90).acceptedSeconds===0);
 await check('FC partiellement absente : bloc exclu',()=>compareFineCadences(rows(90,5.2,i=>i%2?132:null),[[0,90]],90).acceptedSeconds===0);
 await check('Deux pentes proches mais cellules différentes : pas de comparaison',()=>!describeFine([report(0,{gradeB:5.5}),report(1,{gradeB:5.5}),report(2,{gradeB:5.5})]).candidates.length);
 await check('Deux cellules FC différentes : pas de comparaison',()=>!describeFine([report(0,{heartB:135}),report(1,{heartB:135}),report(2,{heartB:135})]).candidates.length);
 await check('Trois dates, même cellule : différences descriptives',()=>{let x=describeFine([report(0),report(1),report(2)]).candidates[0];return x.gradeFrom===5&&x.gradeToExclusive===5.5&&x.heartFrom===130&&x.speedDeltaKmh.median===2&&x.vamDelta.median===100});
 await check('Modes temporels non mélangés',()=>describeFine([report(0),report(1),report(2,{mode:'provisional-interior'})]).candidates.every(x=>!x.sufficientForDescriptiveDisplay));
 await check('Doublons même sans cellule refusés',()=>{let a=report();a.cadences.summary.groups=[];return rejects(()=>describeFine([a,a]))});
 await check('Cellule non conforme refusée',()=>{let a=report();a.cadences.summary.groups[0].gradeCell=5.1;return rejects(()=>describeFine([a]))});
 await check('Véritables FIT fictifs : trois dates et même cellule',async()=>{let x=await inspectFineRepeatability([fit(0),fit(1),fit(2)]);return x.candidates.some(c=>c.sufficientForDescriptiveDisplay&&c.gradeFrom===5&&c.heartFrom===130)});
 await check('FIT fictif FC variable : aucune comparaison',async()=>{let x=await inspectFineRepeatability([fit(0,{edit:p=>({...p,hr:p.i%2?134:135,cad:p.i<180?89:92})})]);return !x.candidates.length});
 await check('Annulation et original intact',async()=>{let a=fit(),b=a.slice();await inspectFineRepeatability([a]);return a.every((v,i)=>v===b[i])&&await rejects(()=>inspectFineRepeatability([a],{active:()=>false}))});
 await check('Aucune prescription ni apprentissage',()=>{let x=describeFine([report(0),report(1),report(2)]);return x.optimalCadence===null&&!x.gridChangeAuthorized&&!x.learningEligible&&!x.persisted});
 return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length};
}
