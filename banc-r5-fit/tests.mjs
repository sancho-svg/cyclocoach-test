import {inspectLocalFit} from './fit-preview.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
const ok=(x,m='Assertion non satisfaite')=>{if(!x)throw Error(m)},fit=o=>new Uint8Array(qualifiedFixture(o));
async function rejects(f){let no=false;try{await f()}catch{no=true}ok(no,'Refus attendu')}
export async function runTests(){const checks=[];async function test(name,f){try{await f();checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}}
 await test('Métadonnées issues des octets et aucune activation',async()=>{const v=await inspectLocalFit(fit({elapsed:120,timer:100,windows:[[0,40],[60,120]]}));ok(v.kind==='road'&&v.elapsedSeconds===120&&v.timerSeconds===100&&v.endMs-v.startMs===120000&&v.crcVerified&&v.recordCount===121&&!v.persisted&&!v.associationAuthorized&&!v.phaseAttributionAuthorized&&!v.learningEligible&&v.officialScore===null)});
 await test('Original inchangé et empreinte reproductible',async()=>{const b=fit({}),before=b.slice(),a=await inspectLocalFit(b),c=await inspectLocalFit(b);ok(a.sha256===c.sha256&&b.every((v,i)=>v===before[i]))});
 await test('CRC incorrect refusé',async()=>{const b=fit({});b[b.length-3]^=1;await rejects(()=>inspectLocalFit(b))});
 await test('FIT tronqué refusé',()=>rejects(()=>inspectLocalFit(fit({}).slice(0,-1))));
 await test('Chronologie hors session refusée',()=>rejects(()=>inspectLocalFit(fit({edit:p=>({...p,t:p.t+1000})}))));
 await test('Tous les horodatages absents refusés',()=>rejects(()=>inspectLocalFit(fit({edit:p=>({...p,t:null})}))));
 await test('Classification indoor, virtuelle, inconnue sans assimilation route',async()=>{for(const [sub,kind] of [[6,'indoor'],[58,'virtual'],[0,'unknown']])ok((await inspectLocalFit(fit({sub}))).kind===kind)});
 await test('Interruption refusée',()=>rejects(()=>inspectLocalFit(fit({}),{active:()=>false})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
