import {createPairs,collect,finishPairs} from '../banc-r8j-comparaisons/pairs.mjs';
import {summarizePairs,publicSummary,inspectLocalComparisons} from './comparisons.mjs';
const a={slope:'5–6 %',cadence:'85–89',seconds:60,blocks:3,speedKmh:18,vam:900,heart:150,heartSeconds:60,gradeCell:5,hrCell:150},b={...a,cadence:'90–94',speedKmh:19,vam:950};
function make(n=4){
 const p=createPairs();
 for(let i=1;i<=n;i++){const day='2026-01-0'+i;for(const m of ['strict','provisional-interior','conditional-candidate']){collect(p.coarse,[a,b],m,day);collect(p.fine,[a,b],m,day,true)}}
 return finishPairs(p);
}
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const run=(r=make())=>summarizePairs(r.sports,r.summary);
 await test('comparaison vitesse et VAM issue du moteur existant',()=>{const r=run().cohorts.coarse.strict.observations[0];return r.speedDelta===1&&r.vamDelta===50&&r.days===4});
 await test('trois modes temporels séparés sans fusion',()=>Object.values(run().cohorts.coarse).every(r=>r.observations.length===1));
 await test('cellules fines et générales distinctes',()=>{const r=run();return r.cohorts.fine.strict.observations[0].gradeCell===5&&r.cohorts.coarse.strict.observations[0].gradeCell===null});
 await test('moins de trois dates : aucune observation publiée',()=>Object.values(run(make(2)).cohorts.coarse).every(r=>r.observations.length===0));
 await test('absence de données explicite',()=>run(make(0)).cohorts.coarse.strict.observations.length===0);
 await test('compte incohérent refusé',()=>{const r=make();r.summary.coarse.strict.displayable=2;return reject(()=>run(r))});
 await test('doublon refusé',()=>{const r=make();r.sports.coarse.push({...r.sports.coarse[0]});r.summary.coarse.strict.candidates++;r.summary.coarse.strict.displayable++;return reject(()=>run(r))});
 await test('mode inconnu refusé',()=>{const r=make();r.sports.coarse.push({...r.sports.coarse[0],mode:'invented'});return reject(()=>run(r))});
 await test('valeur non qualifiée refusée',()=>{const r=make(2);r.sports.coarse[0].speedDelta=1;return reject(()=>run(r))});
 await test('aucune modification de grille ou estimation de cadence optimale',()=>{const r=run();return !r.gridChangeAuthorized&&!r.optimalCadenceDetermined&&!r.standardizedReferencesQualified&&!r.activePrescription});
 await test('diagnostic sans valeurs sportives ni dates',()=>{const s=JSON.stringify(publicSummary(run()));return !s.includes('speedDelta')&&!s.includes('vamDelta')&&!s.includes('85–89')&&!s.includes('2026')});
 await test('lecture réelle sans action explicite refusée',()=>reject(()=>inspectLocalComparisons({explicit:false})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
