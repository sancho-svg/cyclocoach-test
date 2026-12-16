import {prepareAscentPlan,DISTANCE_BASIS} from './profile.mjs';
import {prepareTrace} from '../banc-r12n-recovery/matching.mjs';
import {createAscentDisplay} from '../banc-r13n-ascension/ascent.mjs';
export function runTests(){
 const checks=[],test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name,ok})};
 const p=(m,ele)=>({lat:49+m/111194.9266,lon:.2,ele}),trace=points=>({type:'trace',segments:[points]}),ids={routeKey:'demo',prescriptionId:'p1'};
 const route=()=>trace(Array.from({length:13},(_,i)=>p(i*50,i<2?40:40+(i-2)*3)));
 const prepare=x=>prepareAscentPlan(x,ids),reject=f=>{try{f();return false}catch{return true}};
 test('distance identique à R12N',()=>{const t=route(),a=prepare(t);return Math.abs(a.summary.distanceM-prepareTrace(t).approximateLengthM)<1e-6&&a.distanceBasis===DISTANCE_BASIS});
 test('montée continue détectée',()=>{const a=prepare(route());return a.climbs.length===1&&a.climbs[0].startM>=99&&a.climbs[0].endM>590});
 test('altitude absente interdit profil fictif',()=>{const t=route();t.segments[0].forEach(p=>delete p.ele);const a=prepare(t);return a.climbs.length===0&&a.summary.profileCoverage===0});
 test('lacune altimétrique interrompt montée',()=>{const t=route();t.segments[0][6].ele=null;return prepare(t).climbs.length===0});
 test('trace discontinue refusée',()=>reject(()=>prepare(trace([p(0,40),p(600,70)]))));
 test('plusieurs segments refusés',()=>reject(()=>prepare({type:'trace',segments:[route().segments[0],route().segments[0]]})));
 test('espacement trop grand pour altitude',()=>{const a=prepare(trace([p(0,40),p(300,70),p(600,100)]));return a.summary.profileCoverage===0&&!a.climbs.length});
 test('pente aberrante refusée',()=>!prepare(trace(Array.from({length:13},(_,i)=>p(i*50,40+i*40)))).climbs.length);
 test('descente ne devient pas ascension',()=>!prepare(trace(Array.from({length:13},(_,i)=>p(i*50,100-i*3)))).climbs.length);
 test('plat ne devient pas ascension',()=>!prepare(trace(Array.from({length:13},(_,i)=>p(i*50,100)))).climbs.length);
 test('doublon contradictoire refusé',()=>reject(()=>prepare(trace([p(0,40),p(0,45),p(100,50)]))));
 test('référence obligatoire',()=>reject(()=>prepareAscentPlan(route(),{})));
 test('plan accepté par mode Ascension R13N sans grille autonome',()=>{const a=prepare(route()),c=a.climbs[0],m=createAscentDisplay(a),r=m.update({now:1000,progress:{routeKey:'demo',distanceBasis:DISTANCE_BASIS,reliable:true,direction:'forward',alongM:c.startM+50,at:1000},target:{routeKey:'demo',prescriptionId:'p1',current:true,range:{low:89,high:91}}});return r.mode==='ascent'&&r.target.low===89&&r.target.high===91});
 test('original inchangé et rapport sans coordonnées',()=>{const t=route(),before=JSON.stringify(t),a=prepare(t);return before===JSON.stringify(t)&&!a.summary.coordinatesExported&&!JSON.stringify(a).includes('"lat"')&&!JSON.stringify(a).includes('"lon"')});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
