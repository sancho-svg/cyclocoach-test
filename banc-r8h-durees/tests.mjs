import {qualify,empty,aggregate,selectGate} from './timing.mjs';
import {runTests as prior} from '../banc-r8g-lecture/tests.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const start=1000,session={global:18,fields:{2:start,7:5000,8:5000}},row=(i,edit={})=>({global:20,fields:{253:start+i,3:130,4:90,5:i*600,2:3000+i,6:6000,7:150,...edit}}),gate={mode:'strict',windows:[[1000,1005]],strict:true};
export function runNewTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},q=(rows,kind='road',g=gate)=>qualify([session,...rows],kind,{gate:g}).result.seconds;
 const rows=Array.from({length:6},(_,i)=>row(i));
 check('Six relevés donnent cinq secondes',()=>q(rows).observed===5);
 check('Pause exclue des fenêtres',()=>q(rows,'road',{mode:'strict',windows:[[1000,1002],[1004,1005]]}).observed===3);
 check('Trou de deux secondes non interpolé',()=>q(rows.filter((_,i)=>i!==2)).observed===3);
 check('Horodatage dupliqué exclu des deux côtés',()=>q([rows[0],rows[1],rows[1],...rows.slice(2)]).observed===3);
 check('Chronologie inversée exclue',()=>q([rows[0],rows[2],rows[1],...rows.slice(3)]).observed===0);
 check('FC absente non imputée',()=>q([row(0,{3:null}),...rows.slice(1)]).heart===4);
 check('Cadence zéro distincte du pédalage',()=>q([row(0,{4:0}),...rows.slice(1)]).positiveCadence===4);
 check('Géométrie routière uniquement',()=>q(rows).roadCadenceHeartGeometry===5&&q(rows,'indoor').roadGeometry===0);
 check('Puissance manquante non estimée',()=>q(rows.map((_,i)=>row(i,{7:null})),'indoor').power===0);
 check('Modes conditionnel et strict séparés',()=>{let t=empty().road;aggregate(t,qualify([session,...rows],'road',{gate}));aggregate(t,qualify([session,...rows],'road',{gate:{mode:'conditional-candidate',windows:[[1001,1004]]}}));return t.strict.seconds.observed===5&&t['conditional-candidate'].seconds.observed===3});
 check('Sans chronomètre qualifié : aucune seconde',()=>q(rows,'road',{mode:'declared-only',windows:[]}).observed===0);
 return checks;
}
export function runBinaryTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 check('FIT binaire et chronomètre exact',()=>{let q=qualify(readFIT(qualifiedFixture({elapsed:100})),'road');return q.mode==='strict'&&q.result.seconds.observed===100&&q.result.seconds.roadCadenceHeartGeometry===100});
 check('FIT binaire sans événements : refus temporel',()=>{let q=qualify(readFIT(qualifiedFixture({elapsed:100,events:false})),'road');return q.mode==='declared-only'&&q.result.seconds.observed===0});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...runNewTests(),...runBinaryTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
