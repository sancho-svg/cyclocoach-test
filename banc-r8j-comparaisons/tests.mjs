import {createPairs,collect,observePairs,describePairs,sensitivity,finishPairs,publicReport} from './pairs.mjs';
import {observe,createHistory} from './cohorts.mjs';
import {runTests as prior} from '../banc-r8i-cadences/tests.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const a={slope:'5–6 %',cadence:'85–89',seconds:60,blocks:3,speedKmh:18,vam:900,heart:150,heartSeconds:60,gradeCell:5,hrCell:150};
const b={...a,cadence:'90–94',speedKmh:19,vam:950};
const dates=['2026-01-01','2026-01-02','2026-01-03','2026-01-04'];
export function runNewTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=f=>{try{f();return false}catch{return true}};
 const make=(groups=[a,b],n=3,fine=false)=>{let m=new Map();for(let i=0;i<n;i++)collect(m,groups,'provisional-interior',dates[i],fine);return m;};
 check('Cadences adjacentes dans la même sortie, trois dates',()=>{let x=describePairs(make())[0];return x.displayable&&x.speedDelta===1&&x.vamDelta===50&&x.heartDelta===0&&x.days===3});
 check('Pas de paire entre sorties distinctes',()=>{let m=new Map();for(const d of dates){collect(m,[a],'strict',d);collect(m,[b],'strict',d);}return m.size===0});
 check('Pas de paire pour cadences non adjacentes',()=>make([a,{...b,cadence:'95–99'}]).size===0);
 check('FC trop éloignée ou manquante exclue',()=>make([a,{...b,heart:156}]).size===0&&make([a,{...b,heartSeconds:59}]).size===0);
 check('Seuils de durée et blocs inchangés',()=>make([a,{...b,seconds:59,heartSeconds:59}]).size===0&&make([a,{...b,blocks:2}]).size===0);
 check('Pente différente ou cellule fine différente exclue',()=>make([a,{...b,slope:'3–4 %'}]).size===0&&make([a,{...b,gradeCell:5.5}],3,true).size===0&&make([a,{...b,hrCell:155}],3,true).size===0);
 check('Une date répétée ne devient pas trois dates',()=>{let m=new Map();for(let i=0;i<3;i++)collect(m,[a,b],'strict',dates[0]);return !describePairs(m)[0].displayable});
 check('Modes temporels non mélangés',()=>{let m=new Map();collect(m,[a,b],'strict',dates[0]);collect(m,[a,b],'conditional-candidate',dates[1]);return describePairs(m).length===2&&describePairs(m).every(x=>!x.displayable)});
 check('Médiane quotidienne avant médiane historique',()=>{let m=make();for(let i=0;i<20;i++)collect(m,[a,{...b,speedKmh:28}],'provisional-interior',dates[0]);return describePairs(m)[0].speedDelta===1});
 check('Retrait d’une date et seuils descriptifs',()=>sensitivity([1,1,1],.2)===null&&sensitivity([1,2,3,4],.2).status==='positive-descriptive'&&sensitivity([-1,-2,-3,-4],.2).status==='negative-descriptive'&&sensitivity([-.1,0,.1,.2],.2).status==='within-pilot-margin'&&sensitivity([-1,-1,1,1],.2).status==='unstable-or-small');
 check('Plat sans VAM ni ratio',()=>{let x=describePairs(make([{...a,slope:'0 %',vam:null},{...b,slope:'0 %',vam:null}]))[0];return x.vamDelta===null&&x.ratioDelta===null&&x.vamSensitivity===null});
 check('Doublons de groupes et de sorties refusés',()=>{let p=createPairs(),r={id:'a',mode:'strict',day:dates[0],coarse:[a,b],fine:[]};observePairs(p,r);return reject(()=>observePairs(p,r))&&reject(()=>make([a,a,b]))});
 check('Diagnostic sans performances et sans changement de grille',()=>{let p=createPairs();p.coarse=make([a,b],4);let r=finishPairs(p),x=publicReport({sports:{},pairSports:r.sports,pairHistory:r.summary});return !('sports'in x)&&!('pairSports'in x)&&!JSON.stringify(x).includes('speedDelta')&&!x.pairHistory.gridChangeAuthorized});
 check('Pas de sensibilité avant quatre dates',()=>describePairs(make())[0].speedSensitivity===null&&describePairs(make([a,b],4))[0].speedSensitivity.status==='positive-descriptive');
 check('Groupe aux extrémités ouvertes exclu',()=>make([{...a,cadence:'1–59'},{...b,cadence:'60–64'}]).size===0);
 return checks;
}
export function runBinaryTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 check('Connexion du comparateur aux FIT réels binaires, exclusion intérieur',()=>{const p=createPairs(),h=createHistory();let start=1165399200;const m=readFIT(qualifiedFixture({start,elapsed:360,grade:5.2,edit:r=>({...r,cad:r.i<180?89:92})}));const g={mode:'strict',windows:[[start,start+360]]};observe(h,m,'indoor','i',g,true,()=>true,r=>observePairs(p,r));observe(h,m,'road','r',g,true,()=>true,r=>observePairs(p,r));return p.qualifiedRides===1&&h.roadFiles===1&&p.coarse.size>0&&p.fine.size>0;});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...runNewTests(),...runBinaryTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
