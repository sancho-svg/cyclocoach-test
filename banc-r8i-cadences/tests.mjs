import {createHistory,addGroups,observe,describe,finish,publicReport} from './cohorts.mjs';
import {runTests as prior} from '../banc-r8h-durees/tests.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const g={slope:'5–6 %',cadence:'90–94',seconds:60,blocks:3,speedKmh:18,vam:900,heart:150,heartSeconds:60,gradeCell:5,hrCell:150};
const dates=['2026-01-01','2026-01-02','2026-01-03'];
export function runNewTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=f=>{try{f();return false}catch{return true}};
 const make=(groups=[g],mode='provisional-interior')=>{let m=new Map();for(const d of dates)addGroups(m,groups,mode,d);return m;};
 check('Trois dates qualifiées, médianes et ratio',()=>{let x=describe(make())[0];return x.descriptiveAvailable&&x.speedKmh===18&&x.vam===900&&x.vamPerHeart===6&&x.qualifiedDays===3});
 check('Trois sorties le même jour ne font pas trois dates',()=>{let m=new Map();for(let i=0;i<3;i++)addGroups(m,[g],'strict',dates[0]);return !describe(m)[0].descriptiveAvailable});
 check('Durée ou blocs insuffisants par date',()=>!describe(make([{...g,seconds:59,heartSeconds:59}]))[0].descriptiveAvailable&&!describe(make([{...g,blocks:2}]))[0].descriptiveAvailable);
 check('Modes séparés même sur la même pente',()=>{let m=make();for(const d of dates)addGroups(m,[g],'conditional-candidate',d);return describe(m).length===2});
 check('Absence de FC complète : exclusion',()=>describe(make([{...g,heartSeconds:59}])).length===0);
 check('Cellules fines distinctes',()=>{let m=new Map();for(const d of dates)addGroups(m,[g,{...g,gradeCell:5.5}],'strict',d,true);return describe(m).length===2});
 check('Plat : VAM et ratio absents',()=>{let x=describe(make([{...g,slope:'0 %',vam:null}]))[0];return x.vam===null&&x.vamPerHeart===null});
 check('Médiane par date, non pondérée par durée totale',()=>{let m=new Map();[12,18,24].forEach((v,i)=>addGroups(m,[{...g,speedKmh:v,seconds:i===2?600:60,heartSeconds:i===2?600:60}],'strict',dates[i]));return describe(m)[0].speedKmh===18});
 check('Aucune donnée sportive individuelle exportée',()=>{let h=createHistory();h.coarse=make();const x=finish(h);const p=publicReport(x);return !('sports'in p)&&!JSON.stringify(p).includes('speedKmh')&&!p.summary.optimalCadenceDetermined});
 check('Home-trainer exclu et activité routière non dupliquée',()=>{let h=createHistory();observe(h,[],'indoor','x',{mode:'strict',windows:[]},true);observe(h,[],'road','x',{mode:'declared-only',windows:[]},true);return h.roadFiles===1&&reject(()=>observe(h,[],'road','x',{mode:'declared-only',windows:[]},true))});
 return checks;
}
export function runBinaryTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 check('Trois FIT binaires sur dates distinctes : observations générales et fines',()=>{let h=createHistory();for(let i=0;i<3;i++){let start=1165399200+i*86400,m=readFIT(qualifiedFixture({start,elapsed:180,grade:5.2,cad:92}));observe(h,m,'road','f'+i,{mode:'strict',windows:[[start,start+180]]},true);}let r=finish(h);return r.summary.roadFiles===3&&r.sports.coarse.some(x=>x.descriptiveAvailable)&&r.sports.fine.some(x=>x.descriptiveAvailable);});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...runNewTests(),...runBinaryTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
