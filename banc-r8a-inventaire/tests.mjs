import {inspectDocument,inspectFile,diagnostic} from './inventory.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const hash=async b=>hex(await crypto.subtle.digest('SHA-256',b));
async function ride(i=0){const b=qualifiedFixture({start:1165399200+i*86400,elapsed:20});return {id:await hash(b),fit:hex(b),report:{private:'SECRET_REPORT'}};}
const doc=(rides=[],settings=[])=>({format:'CycloCoach',version:1,rides,settings});
export async function runTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},rejects=async f=>{try{await f();return false}catch{return true}};
 const a=await ride();
 await check('Archive de première version reconnue',async()=>{let r=await inspectDocument(doc([a]));return r.counts.validUnique===1&&r.counts.storedReportPresent===1});
 await check('151 FIT binaires distincts : inventaire complet',async()=>{let rides=[];for(let i=0;i<151;i++)rides.push(await ride(i));let r=await inspectDocument(doc(rides));return r.counts.validUnique===151&&r.counts.entries===151});
 await check('Doublon exact isolé',async()=>{let r=await inspectDocument(doc([a,a]));return r.counts.validUnique===1&&r.counts.duplicates===1});
 await check('Empreinte incorrecte isolée',async()=>{let r=await inspectDocument(doc([{...a,id:'0'.repeat(64)},a]));return r.counts.hashMismatch===1&&r.counts.validUnique===1});
 await check('CRC invalide malgré empreinte valide',async()=>{let b=Uint8Array.from(a.fit.match(/../g),v=>parseInt(v,16));b[b.length-3]^=1;let r=await inspectDocument(doc([{id:await hash(b.buffer),fit:hex(b.buffer)}]));return r.counts.crcOrStructureRejected===1&&!r.counts.validUnique});
 await check('Hexadécimal incorrect isolé',async()=>{let r=await inspectDocument(doc([{...a,fit:'zz'.repeat(20)}]));return r.counts.invalidHexOrSize===1});
 await check('Entrée mal formée isolée',async()=>{let r=await inspectDocument(doc([null,a]));return r.counts.invalidEntry===1&&r.counts.validUnique===1});
 await check('Paramètres connus recensés sans valeurs',async()=>{let r=await inspectDocument(doc([a],[{id:'profile',value:{private:'SECRET_PROFILE'}},{id:'history',value:{private:'SECRET_HISTORY'}}]));let s=JSON.stringify(diagnostic(r));return r.settings.knownKeys===2&&r.settings.present.history&&!s.includes('SECRET')&&!s.includes(a.id)});
 await check('Paramètres inconnus recensés sans leur nom',async()=>{let r=await inspectDocument(doc([],[{id:'SECRET_KEY',value:{}}]));return r.settings.unknownKeys===1&&!JSON.stringify(r).includes('SECRET_KEY')});
 await check('Paramètres dupliqués et invalides séparés',async()=>{let r=await inspectDocument(doc([],[{id:'profile',value:{}},{id:'profile',value:{}},{id:'profile',value:null}]));return r.settings.duplicates===1&&r.settings.invalidEntries===1});
 await check('Version inconnue refusée',()=>rejects(()=>inspectDocument({...doc(),version:2})));
 await check('Archive au-delà de 2000 entrées refusée',()=>rejects(()=>inspectDocument(doc(Array(2001).fill(a)))));
 await check('Fichier trop volumineux refusé avant lecture',()=>rejects(()=>inspectFile({size:129*1024*1024,text:async()=>{throw Error('Lecture interdite')}})));
 await check('Lecture JSON complète via sélection',async()=>{let t=JSON.stringify(doc([a]));return (await inspectFile({size:t.length,text:async()=>t})).counts.validUnique===1});
 await check('Interruption durant inventaire',async()=>{let active=true;return rejects(()=>inspectDocument(doc([a,a]),{active:()=>active,progress:()=>{active=false}}))});
 await check('Original inchangé, aucune restauration ni apprentissage',async()=>{let b=doc([a]),before=JSON.stringify(b),r=await inspectDocument(b);return before===JSON.stringify(b)&&!r.restoreAuthorized&&!r.learningEligible&&!r.persisted&&!r.settingsValuesValidated});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
