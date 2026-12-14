import {createAudit,inspectRide,finishAudit,publicReport} from './audit.mjs';
import {createPairs,observePairs,finishPairs} from '../banc-r8j-comparaisons/pairs.mjs';
import {runTests as prior} from '../banc-r8j-comparaisons/tests.mjs';
import {createHistory,observe} from './cohorts.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const a={slope:'5–6 %',cadence:'85–89',seconds:60,blocks:3,speedKmh:18,vam:900,heart:150,heartSeconds:60,gradeCell:5,hrCell:150};
const b={...a,cadence:'90–94'};
const ride=(fine=[a,b],id='a',day='2026-01-01',mode='provisional-interior')=>({id,day,mode,coarse:fine,fine,geometrySeconds:200,coarseSeconds:180,fineSeconds:120});
function calc(rs){const h=createAudit(),p=createPairs();for(const r of rs){inspectRide(h,r);observePairs(p,r);}return finishAudit(h,finishPairs(p).summary).results;}
export function runNewTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=f=>{try{f();return false}catch{return true}},one=rs=>calc(rs)['provisional-interior'];
 check('Entonnoir de référence et égalité avec R8J',()=>{let x=one([ride()]);return x.standard.pairs===1&&x.stages.closeHeart===1&&x.geometrySeconds===200;});
 check('Pente fine différente identifiée',()=>{let x=one([ride([a,{...b,gradeCell:5.5}])]);return x.stages.adjacentSameSlope===1&&x.stages.sameGrade===0;});
 check('Cellule cardiaque différente identifiée',()=>{let x=one([ride([a,{...b,hrCell:155,heart:155}])]);return x.stages.sameGrade===1&&x.stages.sameHeartCell===0;});
 check('Durée insuffisante : scénario exploratoire isolé',()=>{let x=one([ride([a,{...b,seconds:30,heartSeconds:30,blocks:2}])]);return x.stages.sameHeartCell===1&&x.stages.durationAndBlocks===0&&x.standard.pairs===0&&x.exploratory.pairs===1;});
 check('Mesure incomplète exclue dans les deux scénarios',()=>{let x=one([ride([a,{...b,heartSeconds:59}])]);return x.stages.durationAndBlocks===1&&x.stages.validMeasures===0&&x.exploratory.pairs===0;});
 check('FC trop éloignée identifiée',()=>{let x=one([ride([a,{...b,heart:156}])]);return x.stages.validMeasures===1&&x.stages.closeHeart===0;});
 check('Trois dates et non trois sorties le même jour',()=>{let x=one([ride([a,b],'1'),ride([a,b],'2'),ride([a,b],'3')]);return x.standard.occurrences===3&&x.standard.repeatedOnThreeDates===0;});
 check('Répétabilité exploratoire sans promotion',()=>{let f=[a,{...b,seconds:30,heartSeconds:30,blocks:2}],x=one([ride(f,'1','2026-01-01'),ride(f,'2','2026-01-02'),ride(f,'3','2026-01-03')]);return x.exploratory.repeatedOnThreeDates===1&&x.standard.repeatedOnThreeDates===0;});
 check('Modes distincts',()=>{let x=calc([ride(),ride([a,b],'2','2026-01-02','conditional-candidate')]);return x['provisional-interior'].standard.pairs===1&&x['conditional-candidate'].standard.pairs===1;});
 check('Double lecture et durée incohérente refusées',()=>{let h=createAudit();inspectRide(h,ride());return reject(()=>inspectRide(h,ride()))&&reject(()=>inspectRide(createAudit(),{...ride(),fineSeconds:190}));});
 check('Diagnostic sans performances, sans dates individuelles',()=>{let h=createAudit(),p=createPairs(),r=ride();inspectRide(h,r);observePairs(p,r);let x=finishAudit(h,finishPairs(p).summary),s=JSON.stringify(publicReport({audit:x,sports:{},pairSports:{}}));return !s.includes('2026-01-01')&&!s.includes('speedKmh')&&!x.exploratoryPromotionAuthorized&&!x.gridChangeAuthorized;});
 return checks;
}
export function runBinaryTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 check('FIT binaire : audit des blocs et égalité avec R8J',()=>{let h=createHistory(),p=createPairs(),a=createAudit(),start=1165399200,m=readFIT(qualifiedFixture({start,elapsed:360,grade:5.2,edit:r=>({...r,cad:r.i<180?89:92})}));observe(h,m,'road','r',{mode:'strict',windows:[[start,start+360]]},true,()=>true,r=>{observePairs(p,r);inspectRide(a,r);});return finishAudit(a,finishPairs(p).summary).results.strict.standard.pairs>0;});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...runNewTests(),...runBinaryTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
