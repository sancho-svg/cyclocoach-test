import {comparePairedFits,publicSummary} from './pair.mjs';
import {roadFixture} from '../banc-r17m-fantome-gps-lacunes/fixture.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
const context={source:'simulation-fixture',sameOrderedRouteReviewed:true,weatherComparable:true,effortComparable:true,stopsReviewed:true,commonCadenceTargetReviewed:true};
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const item=async(o={})=>{const raw=roadFixture({elapsed:300,grade:5,...o});return {id:await hash(raw),raw}};
 const a=await item({hr:140,cad:89}),b=await item({hr:135,cad:91}),slow=await item({elapsed:600,dx:3,speed:10.8,hr:135,cad:91}),gap=await item({edit:p=>p.i===150?null:p}),shift=await item({edit:p=>({...p,i:p.i+10})}),missing=await item({edit:p=>({...p,hr:null,cad:null})});
 const run=(o={})=>comparePairedFits({mode:'simulation',historical:a,live:b,context,target:[89,91],...o});
 await test('mesures FIT réellement décodées sur segments communs',async()=>{const r=await run();return r.status==='paired-fixture-comparison'&&r.pairedSegments>=4&&r.bilan.deltas.heartBpm===-5&&r.bilan.deltas.cadenceRpm===2});
 await test('deux vitesses et nombres de points différents',async()=>{const r=await run({live:slow});return r.status==='paired-fixture-comparison'&&r.bilan.deltas.speedKmh<0&&r.bilan.deltas.vam<0});
 await test('GPS historique lacunaire exclu',async()=>{const r=await run({live:gap});return r.reason==='observed-trace-unqualified'});
 await test('bornes spatiales différentes exclues',async()=>{const r=await run({live:shift});return r.reason==='endpoints-divergent'});
 await test('capteurs manquants non remplacés par zéro',async()=>{const r=await run({live:missing});return r.bilan?.deltas?.heartBpm===null&&r.bilan?.deltas?.cadenceRpm===null});
 await test('cible non qualifiée masquée',async()=>{const r=await run({context:{...context,commonCadenceTargetReviewed:false}});return r.bilan.deltas.targetPercent===null});
 await test('météo inconnue bloque comparaison',async()=>{const r=await run({context:{...context,weatherComparable:false}});return r.bilan===null});
 await test('empreinte divergente refusée',()=>reject(()=>run({live:{...b,id:slow.id}})));
 await test('même original non comparé à lui-même',()=>reject(()=>run({live:a})));
 await test('mode réel interdit',()=>reject(()=>run({mode:'live'})));
 await test('interruption refuse le résultat',()=>reject(()=>run({active:()=>false})));
 await test('aucun export des valeurs ou coordonnées privées',async()=>{const r=publicSummary(await run());return !Object.hasOwn(r,'bilan')&&!JSON.stringify(r).includes(a.id)&&!r.referenceApproved});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
