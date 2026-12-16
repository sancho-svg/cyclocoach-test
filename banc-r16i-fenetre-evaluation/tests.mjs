import {inspectTestWindow,publicSummary} from './window.mjs';
import {referenceFixture} from '../banc-r14i-archives-reference/fixture.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
const start=1165399200,ms=631065600000+start*1000;
async function make(opts={},change={}){
 const raw=referenceFixture({start,elapsed:3900,sub:6,grade:0,power:200,...opts});
 return {raw,expectedHash:await hash(raw),plan:{source:'simulation-fixture',method:'power-20',createdAt:ms-60000,startedAt:ms-1000,startOffsetS:2700,durationS:1200,...change},now:ms+86400000};
}
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const run=async(opts={},change={})=>inspectTestWindow(await make(opts,change));
 await test('fenêtre fixe techniquement valide sans FTP calculée',async()=>{const r=await run();return r.windowQualified&&r.ftpWatts===null&&!r.assessmentEligible&&!r.protocolVerified});
 await test('horloge sans événements : refus FTP mais description non exclue',async()=>{const r=await run({events:false});return r.reason==='strict-clock-required'&&r.descriptiveUseNotExcluded});
 await test('chronométrage fractionnaire reste conditionnel',async()=>{const r=await run({timer:3899.5});return r.timerMode==='provisional-interior'&&r.reason==='strict-clock-required'});
 await test('pause dans la fenêtre prévue non contournée',async()=>{const r=await run({timer:3800,windows:[[0,3000],[3100,3900]]});return r.reason==='fixed-window-not-continuous'});
 await test('échantillon manquant non interpolé',async()=>{const r=await run({edit:p=>p.i===3000?null:p});return r.reason==='samples-incomplete'});
 await test('fréquence cardiaque manquante',async()=>{const r=await run({edit:p=>p.i===3000?{...p,hr:null}:p});return r.reason==='heart-samples-incomplete'});
 await test('puissance absente ne devient pas zéro',async()=>{const r=await run({power:65535});return r.reason==='power-samples-incomplete'});
 await test('puissance nulle ne valide pas évaluation',async()=>{const r=await run({power:0});return r.reason==='no-positive-power'});
 await test('environnement divergent',async()=>{const r=await run({sub:7});return r.reason==='environment-mismatch'});
 await test('départ du FIT avant journal du départ',async()=>{const r=await run({}, {startedAt:ms+1000});return r.reason==='session-time-mismatch'});
 await test('empreinte divergente refusée',async()=>{const a=await make();a.expectedHash='f'.repeat(64);return reject(()=>inspectTestWindow(a))});
 await test('preuve de plan non simulée refusée',async()=>{const a=await make();a.plan.source='local';return reject(()=>inspectTestWindow(a))});
 await test('annulation refusée',async()=>{const a=await make();return reject(()=>inspectTestWindow({...a,active:()=>false}))});
 await test('diagnostic sans valeurs privées et aucune échéance modifiée',async()=>{const r=await run(),p=publicSummary(r);return !Object.hasOwn(p,'ftpWatts')&&!Object.hasOwn(p,'date')&&!r.reviewDateUpdated&&!p.privateValuesExported});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
