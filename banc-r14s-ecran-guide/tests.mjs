import {guidedScene,paintGuided} from './view.mjs';
import {createGuidedRehearsal} from './rehearsal.mjs';
import {fixture} from '../banc-r14o-protocoles-guides/tests.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const f={simulation:true,state:'active',phase:'Travail',target:{metric:'heart',range:[120,130]},remainingS:125};
 test('cible lisible et temps restant',()=>{const r=guidedScene(f);return r.active&&r.target==='120–130'&&r.remaining==='2:05'});
 test('cadence distinguée de fréquence cardiaque',()=>guidedScene({...f,target:{metric:'cadence',range:[89,91]}}).unit==='tr/min · cible');
 test('phase suspendue masque anciennes valeurs',()=>['held','paused','completed','interrupted'].every(state=>guidedScene({...f,state}).target==='—'));
 test('entrée réelle et valeurs invalides refusées',()=>!guidedScene({...f,simulation:false}).active&&!guidedScene({...f,target:{metric:'heart',range:[130,120]}}).active);
 test('rendu ne touche pas carte ou capteurs',()=>{const touched=[],doc={getElementById(id){touched.push(id);return {dataset:{},textContent:''}}};paintGuided(doc,f);return touched.length===6&&touched.every(id=>id.startsWith('guided'))});
 const make=()=>{const a=fixture('effort-recovery','road'),r=createGuidedRehearsal(a);r.start(0);return {r,a,step:(nav={})=>r.step(1000,{sessionId:a.sessionId,routeRevision:a.routeRevision,profileRevision:a.profile.revision,motionQualified:true,environmentQualified:true,roadExerciseClear:true,healthWarning:false,heart:{value:105,qualified:true,at:1000}},{routeRevision:a.routeRevision,qualified:true,gpsOK:true,at:1000,hold:false,...nav})}};
 test('carrefour prioritaire neutralise cible même si autre port dit dégagé',()=>make().step({hold:true}).target===null);
 test('preuve de route étrangère ou périmée neutralise cible',()=>make().step({routeRevision:'other'}).target===null&&make().step({qualified:false}).target===null);
 test('perte GPS neutralise cible',()=>make().step({gpsOK:false}).target===null);
 test('épreuve qualifiée affiche cible',()=>make().step().target!==null);
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
