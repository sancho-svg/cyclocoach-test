import {preparePrivateReview,publicSummary,createLocalPreparation} from './prepare.mjs';
import {roadFixture} from '../banc-r17m-fantome-gps-lacunes/fixture.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {reviewObservedRoute} from '../banc-r17v-fantome-bornes-observees/review.mjs';
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const raw=roadFixture({elapsed:300,grade:5}),id=await hash(raw),trace=reviewObservedRoute(readFIT(raw)).trace;
 const original={schema:'R18J-private-original-v1',id,raw,trace,referenceApproved:false};
 await test('original réexaminé sans autorisation de rouler',async()=>{const r=await preparePrivateReview(original);return r.status==='review-required'&&!r.realExecutionAuthorized&&!r.referenceApproved});
 await test('bornes exactes distinctes de preuve de parcours entier',async()=>{const r=await preparePrivateReview(original);return r.exactRecordedBoundaries&&!r.fullSessionReplayProven});
 await test('distances et durées déclarées et observées distinctes',async()=>{const r=await preparePrivateReview(original);return r.declaredElapsedMs===300000&&r.observedElapsedS===300&&r.declaredDistanceM===1800&&r.observedLengthM>1700});
 await test('empreinte divergente refusée',()=>reject(()=>preparePrivateReview({...original,id:'f'.repeat(64)})));
 await test('trace fournie altérée refusée',()=>reject(()=>preparePrivateReview({...original,trace:{...trace,elapsedS:301}})));
 await test('aucun passage automatique au réel',()=>reject(()=>preparePrivateReview({...original,referenceApproved:true})));
 await test('revue météo récupération et sens exigée',async()=>{const r=await preparePrivateReview(original);return ['weather','recovery','whole-original-route-and-direction'].every(k=>r.requiredReviews.includes(k))});
 await test('export sans trajet ni empreinte',async()=>{const r=publicSummary(await preparePrivateReview(original));return !Object.hasOwn(r,'trace')&&!JSON.stringify(r).includes(id)&&!r.privateValuesExported});
 await test('lecture locale non implicite refusée',()=>reject(()=>createLocalPreparation().run()));
 await test('interruption refuse le résultat',()=>reject(()=>preparePrivateReview(original,{active:()=>false})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
