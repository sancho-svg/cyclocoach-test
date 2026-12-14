import {describeCohorts,inspectFiles,diagnostic} from './history.mjs';
import {runTests as prior} from '../banc-r7e-exclusions/tests.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
const T=1800000000000;
const report=(i,{cadence='90–94',mode='strict',seconds=90,blocks=4,heartSeconds=seconds,speed=20,shift=0,gradeCell=5,kind='road',slope='5–6 %'}={})=>({preview:{startMs:T+i*86400000+shift,kind},cadences:{eligible:kind==='road',mode,summary:{groups:[{slope,cadence,seconds,blocks,heartSeconds,heart:130,speedKmh:speed,vam:1000,gradeCell,hrCell:130}]}}});
export async function runNewTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 check('Trois dates : observation sans paire intra-sortie',()=>{let x=describeCohorts([report(0),report(1),report(2)])[0];return x.descriptiveAvailable&&x.qualifiedDays===3&&x.speedKmh===20&&x.vamPerHeart===7.69});
 check('Deux dates : aucune valeur sportive affichée',()=>{let x=describeCohorts([report(0),report(1)])[0];return !x.descriptiveAvailable&&x.speedKmh===null&&x.vam===null});
 check('Deux sorties le même jour ne comptent que pour une date',()=>describeCohorts([report(0),report(0,{shift:3600000}),report(1)])[0].qualifiedDays===2);
 check('Durées et blocs cumulés dans une date, jamais entre dates',()=>{let x=describeCohorts([report(0,{seconds:30,blocks:2}),report(0,{seconds:30,blocks:2,shift:3600000}),report(1,{seconds:59})])[0];return x.observedDays===2&&x.qualifiedDays===1});
 check('Médiane quotidienne, une voix par date',()=>describeCohorts([report(0,{speed:10}),report(0,{speed:30,shift:3600000}),report(1,{speed:22}),report(2,{speed:24})])[0].speedKmh===22);
 check('Modes temporels non mélangés',()=>describeCohorts([report(0),report(1),report(2,{mode:'provisional-interior'})]).every(x=>!x.descriptiveAvailable));
 check('FC incomplète exclue',()=>describeCohorts([report(0,{heartSeconds:89})]).length===0);
 check('Cellules fines non fusionnées',()=>describeCohorts([report(0),report(1),report(2,{gradeCell:5.5})],{fine:true}).every(x=>!x.descriptiveAvailable));
 check('Indoor et mode déclaré exclus',()=>describeCohorts([report(0,{kind:'indoor'}),report(1,{mode:'declared-only'})]).length===0);
 check('Plat sans VAM ni ratio',()=>{let x=describeCohorts([0,1,2].map(i=>report(i,{slope:'0 %'})))[0];return x.descriptiveAvailable&&x.vam===null&&x.vamPerHeart===null});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...await runNewTests()];
 try{const files=Array.from({length:3},(_,i)=>{const b=qualifiedFixture({start:1165399200+i*86400,elapsed:360,grade:5.2,cad:90});return {size:b.byteLength,arrayBuffer:async()=>b.slice(0)}});const r=await inspectFiles(files),d=diagnostic(r);checks.push({name:'FIT binaires : observations sans paire et diagnostic privé',ok:d.comparisons===0&&d.independent.coarse.displayable>0&&d.independent.fine.displayable>0&&!JSON.stringify(d).includes('speedKmh')&&!r.learningEligible&&!r.gridChangeAuthorized});}catch(e){checks.push({name:'FIT binaires : observations sans paire et diagnostic privé',ok:false,error:String(e)})}
 return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length};
}
