import * as V from './h6g3g6-core-sim4e4b-vault.mjs';
import * as R from './h6g3g6-core-sim4e4b-restore.mjs';
import * as S from './h6g3g6-core-sim4e4b-store.mjs';
import * as C from './h6g3g6-core-sim4e4b-session.mjs';
import * as B from './h6g3g6-core-sim4e4b-security.mjs';
import * as E from './h6g3g6-core-sim4e4b-crypto.mjs';
import * as Z from './h6g3g6-core-sim4e4b-compression.mjs';
import {fixture} from './h6g3g6-core-sim4e4b-compression-tests.mjs';
import {runTests as prior} from './h6g3g6-core-sim4e4b-restore-tests.mjs';
const pass='simulation fictive D4 seulement';
export async function runVaultTests(progress=()=>{},out=[]){const names=[],handles=[];let d,raw=[],sealed=[];const reject=async(fn,re)=>{try{await fn();return false}catch(e){return !re||re.test(e.message)}};const snap=async()=>JSON.stringify(await V.list(d));const test=async(name,fn)=>{const t=performance.now();let result;try{if(!await fn())throw Error('Assertion non satisfaite');result={name,ok:true}}catch(e){result={name,ok:false,error:String(e.message)}}out.push({...result,durationMs:performance.now()-t});progress(out.length)};const baseline=(await indexedDB.databases()).map(x=>x.name);
try{
await test('SIM4D4 : coffre indépendant vide et quatre archives fictives',async()=>{const n=V.VAULT+'.test.'+S.uid();names.push(n);d=await V.openVault(n);handles.push(d);for(let i=1;i<=4;i++){raw.push(Z.utf8(await B.encode(fixture(i))));sealed.push((await E.encryptArchive(raw.at(-1),pass,pass)).bytes)}return (await V.list(d)).length===0});
await test('SIM4D4 : création locale authentifiée et relecture',async()=>{const m=await V.create(d,raw[0],pass,pass);const r=await V.retrieve(d,m.generation,pass);return m.generation===1&&m.samples===1&&Z.same((await E.decryptArchive(r.bytes,pass)).bytes,raw[0])});
await test('SIM4D4 : import chiffré et trois générations ordonnées',async()=>{await V.keep(d,sealed[1],pass);await V.keep(d,sealed[2],pass);return (await V.list(d)).map(x=>x.generation).join()==='3,2,1'});
await test('SIM4D4 : phrase incorrecte et fichier altéré sans rotation',async()=>{const before=await snap(),bad=sealed[3].slice();bad[bad.length-1]^=1;return await reject(()=>V.keep(d,sealed[3],'phrase fictive incorrecte'))&&await reject(()=>V.keep(d,bad,pass))&&await snap()===before});
await test('SIM4D4 : doublon de contenu malgré chiffrement différent',async()=>{const before=await snap();return await reject(()=>V.keep(d,sealed[0],pass),/Doublon/)&&await snap()===before});
await test('SIM4D4 : rotation interrompue conserve les trois générations',async()=>{const before=await snap();return await reject(()=>V.keep(d,sealed[3],pass,{abort:true}))&&await snap()===before});
await test('SIM4D4 : quatrième génération, seules les trois dernières restent',async()=>{const m=await V.keep(d,sealed[3],pass);return m.generation===4&&(await V.list(d)).map(x=>x.generation).join()==='4,3,2'&&await reject(()=>V.retrieve(d,1,pass),/absente/)});
await test('SIM4D4 : fermeture et réouverture, métadonnées et fichiers conservés',async()=>{const before=await snap(),n=d.name;d.close();d=await V.openVault(n);handles.push(d);return await snap()===before&&Z.same((await V.retrieve(d,2,pass)).bytes,sealed[1])});
await test('SIM4D4 : génération antérieure restaurable dans base vide',async()=>{const n=S.DB+'.test.vault.'+S.uid();const work=await S.open(n);try{const r=await V.retrieve(d,2,pass);await R.restore(work,await R.preview(r.bytes,pass),true);return Z.same(Z.utf8(await C.exportArchives(work)),raw[1])}finally{work.close();await S.drop(n)}});
await test('SIM4D4 : copie récente corrompue, génération antérieure intacte',async()=>{await V.damageTest(d,4);return await reject(()=>V.retrieve(d,4,pass),/Intégrité/)&&Z.same((await V.retrieve(d,3,pass)).bytes,sealed[2])});
await test('SIM4D4 : concurrence et isolement, refus des coffres étrangers',async()=>{const n=d.name,e=await V.openVault(n);handles.push(e);const r=await Promise.allSettled([V.keep(d,sealed[0],pass),V.keep(e,sealed[0],pass)]);return r.filter(x=>x.status==='fulfilled').length===1&&(await V.list(d)).length===3&&await reject(()=>V.list({name:'autre'}),/étranger/)});
}finally{for(const h of handles)h.close();for(const n of names)await V.dropTest(n)}
await test('SIM4D4 : nettoyage du coffre temporaire',async()=>{const after=(await indexedDB.databases()).map(x=>x.name);return after.filter(n=>!baseline.includes(n)&& (n.startsWith(V.VAULT+'.test.')||n.startsWith(S.DB+'.test.'))).length===0});return out}
export async function runTests(progress=()=>{}){return runVaultTests(progress,await prior(progress))}
