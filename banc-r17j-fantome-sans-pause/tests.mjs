import {assessPauses} from './pauses.mjs';
import {prepareGhost} from '../banc-r17a-fantome-chronologie/timeline.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {roadFixture} from '../banc-r14j-preuves-environnements/road-fixture.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {selectGhost,shortlist} from '../banc-r17d-fantome-selection/selection.mjs';
const start=1165399200,now=Date.parse('2027-01-01T12:00:00Z'),limits={durationMinutes:[4,8],distanceKm:[1,3],ascentM:[0,100],ageDays:[1,100]};
async function item(o={}){const raw=roadFixture({start,elapsed:360,grade:0,...o}),id=await hash(raw),m=readFIT(raw),s=m.find(x=>x.global===18).fields,r=await prepareGhost({raw,expectedHash:id});return {raw,id,m,r,entry:{kind:'road',primary:{source:'coros',id},reviewKey:JSON.stringify([s[2],s[7],s[8],s[9],2,7,'road'])}}}
const assess=x=>assessPauses(x.m,x.r.trace);
function args(items){return {mode:'simulation',catalog:{source:['a','b','c'].map(x=>x.repeat(64)),manifest:{schema:'R8F-private-manifest-v1',activities:items.map(x=>x.entry)}},limits,now,resolveOriginal:async id=>items.find(x=>x.id===id)?.raw??null}}
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const a=await item({start:start+86400,elapsed:330}),b=await item({start:start+172800,events:false}),c=await item({start:start+259200,timer:355,windows:[[0,100],[105,360]]}),d=await item({start:start+345600,timer:340,windows:[[0,100],[120,360]]});
 const stopped=await item({elapsed:360,edit:p=>p.i>=100&&p.i<=112?{...p,i:100,d:600,speed:0}:p.i>112?{...p,i:p.i-12,d:(p.i-12)*6}:p});
 const missing=await item({edit:p=>p.i===100?{...p,speed:null}:p});
 await test('chronologie stricte et mouvement observé : priorité 1',()=>assess(a).tier===1);
 await test('chronométrage incomplet sans arrêt détecté : priorité 2',()=>assess(b).tier===2);
 await test('pause courte quantifiée : priorité 3',()=>assess(c).tier===3&&assess(c).timerPauseS===5);
 await test('pause importante exclue',()=>assess(d).tier===null&&assess(d).reason==='pause-too-large');
 await test('immobilité malgré chronomètre actif détectée',()=>assess(stopped).stationaryObservedS>=10&&assess(stopped).tier===null);
 await test('vitesse manquante : aucune certitude sans pause',()=>assess(missing).tier===null&&assess(missing).uncertainS>0);
 await test('cause manuelle ou automatique non inventée',()=>assess(c).pauseCause==='unknown'&&!assess(c).physicalAbsenceProven);
 await test('sans pause qualifiée préférée à durée plus proche',async()=>{const r=await selectGhost(args([a,b,c]));return r.candidate.id===a.id&&r.candidate.pauseEvidence.tier===1});
 await test('priorité 2 avant pause limitée',async()=>{const r=await selectGhost(args([b,c]));return r.candidate.id===b.id});
 await test('pause limitée seulement en recours',async()=>{const r=await selectGhost(args([c,d]));return r.candidate.id===c.id});
 await test('aucun parcours si pauses importantes ou inconnues',async()=>!(await selectGhost(args([d,missing]))).candidate);
 await test('pas de modification du FIT original',async()=>{const id=await hash(c.raw);await selectGhost(args([c]));return id===await hash(c.raw)});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
