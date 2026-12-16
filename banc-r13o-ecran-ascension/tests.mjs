import {createAscentDisplay} from '../banc-r13n-ascension/ascent.mjs';
import {ascentScene,paintAscent} from './view.mjs';
import {plan,stages,input} from './fixture.mjs';
export function runTests(){
 const checks=[],test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name,ok})};
 const state=i=>createAscentDisplay(plan).update(input(stages[i],1000));
 test('cadence normale avant montée',()=>ascentScene(state(0)).cadence==='93–96'&&!ascentScene(state(0)).active);
 test('approche à 35 m reste carte',()=>state(1).announcementCandidate.distanceM===35&&!ascentScene(state(1)).active);
 test('mode automatique au pied',()=>ascentScene(state(2)).active);
 test('profil et distance restant exacts',()=>{const r=ascentScene(state(3));return r.remaining==='800 m'&&r.profile.startsWith('M ')&&(r.profile.match(/L /g)||[]).length===5&&r.marker.x>12&&r.marker.x<288});
 test('cible à valeur unique lisible',()=>ascentScene(state(4)).cadence==='89');
 test('pas de cible fictive',()=>ascentScene(state(5)).cadence==='—'&&!ascentScene(state(5)).active);
 test('sommet revient carte',()=>!ascentScene(state(6)).active);
 test('profil incohérent refusé',()=>{const x=state(3);x.climb.remainingM=5;return !ascentScene(x).active});
 test('profil non fini refusé',()=>{const x=state(3);x.climb.profile[0].ele=NaN;return !ascentScene(x).active});
 test('distance en km lisible',()=>ascentScene(state(2)).remaining==='1,5 km');
 test('rendu ne touche ni capteurs ni carte ni zoom',()=>{const ids=[],nodes=new Map(),d={getElementById(id){ids.push(id);if(!nodes.has(id))nodes.set(id,{dataset:{},setAttribute(){},removeAttribute(){}});return nodes.get(id)}};paintAscent(d,state(3));paintAscent(d,state(6));return !ids.some(id=>/sensor|map|zoom|arrow/i.test(id))&&nodes.get('navigationFrame').dataset.mode==='map'&&nodes.get('ascentPanel').hidden});
 test('source intacte après rendu',()=>{const s=state(3),before=JSON.stringify(s);ascentScene(s);return before===JSON.stringify(s)});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
