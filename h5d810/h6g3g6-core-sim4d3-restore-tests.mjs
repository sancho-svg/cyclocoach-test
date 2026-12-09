import * as R from './h6g3g6-core-sim4d3-restore.mjs';
import * as S from './h6g3g6-core-sim4d3-store.mjs';
import * as B from './h6g3g6-core-sim4d3-security.mjs';
import * as E from './h6g3g6-core-sim4d3-crypto.mjs';
import * as Z from './h6g3g6-core-sim4d3-compression.mjs';
import * as C from './h6g3g6-core-sim4d3-session.mjs';
import {fixture} from './h6g3g6-core-sim4d3-compression-tests.mjs';
import {runTests as prior} from './h6g3g6-core-sim4d3-crypto-tests.mjs';
const pass='simulation fictive D3 seulement';
export async function runRestoreTests(progress=()=>{},out=[],baseline=null){const reject=async(fn,re)=>{try{await fn();return false}catch(e){return !re||re.test(e.message)}};let raw,sealed;
async function test(name,fn){const t=performance.now(),dbs=[];let result;const open=async()=>{const name=S.DB+'.test.restore.'+S.uid(),db=await S.open(name);dbs.push([name,db]);return db};try{if(!await fn(open))throw Error('Assertion non satisfaite');result={name,ok:true}}catch(e){result={name,ok:false,error:String(e.message)}}finally{for(const [n,d] of dbs){d.close();try{await S.drop(n)}catch(e){result={name,ok:false,error:'Nettoyage : '+e.message}}}}out.push({...result,durationMs:performance.now()-t});progress(out.length)}
const p=()=>R.preview(sealed,pass),empty=async d=>Object.values(await S.counts(d)).every(v=>v===0);
await test('SIM4D3 : aperçu authentifié sans écriture',async open=>{raw=await B.encode(fixture(666));sealed=(await E.encryptArchive(Z.utf8(raw),pass,pass)).bytes;const d=await open(),v=await p();return v.samples===666&&v.activities===1&&await empty(d)});
await test('SIM4D3 : restauration intégrale et relecture',async open=>{const d=await open();await R.restore(d,await p(),true);return await C.exportArchives(d)===raw});
await test('SIM4D3 : confirmation explicite requise',async open=>{const d=await open();const v=await p();return await reject(()=>R.restore(d,v,false),/Confirmation/)&&await empty(d)});
await test('SIM4D3 : aperçu annulé refusé',async open=>{const d=await open(),v=await p();R.cancel(v);return await reject(()=>R.restore(d,v,true),/Aperçu/)&&await empty(d)});
await test('SIM4D3 : aperçu falsifié refusé',async open=>{const d=await open(),v=await p();return await reject(()=>R.restore(d,{...v},true),/Aperçu/)&&await empty(d)});
await test('SIM4D3 : phrase incorrecte et archive altérée refusées',async open=>{const d=await open(),b=sealed.slice();b[b.length-1]^=1;return await reject(()=>R.preview(sealed,'autre phrase fictive longue'))&&await reject(()=>R.preview(b,pass))&&await empty(d)});
await test('SIM4D3 : base archivée occupée protégée',async open=>{const d=await open();await R.restore(d,await p(),true);const v=await p();return await reject(()=>R.restore(d,v,true),/occupée/)&&await C.exportArchives(d)===raw});
await test('SIM4D3 : séance active protégée',async open=>{const d=await open();await C.command(d,0,'start');const before=await C.read(d),v=await p();return await reject(()=>R.restore(d,v,true),/occupée/)&&JSON.stringify(await C.read(d))===JSON.stringify(before)});
await test('SIM4D3 : interruption annule toutes les écritures',async open=>{const d=await open(),v=await p();return await reject(()=>R.restore(d,v,true,{abort:true}))&&await empty(d)});
await test('SIM4D3 : deux restaurations concurrentes, une seule',async open=>{const d=await open(),a=await p(),b=await p();const r=await Promise.allSettled([R.restore(d,a,true),R.restore(d,b,true)]);return r.filter(x=>x.status==='fulfilled').length===1&&await C.exportArchives(d)===raw});
await test('SIM4D3 : fermeture, réouverture et nouveau départ',async open=>{const d=await open(),n=d.name;await R.restore(d,await p(),true);d.close();const e=await S.open(n);try{if(await C.exportArchives(e)!==raw)return false;await C.command(e,22,'start');await C.command(e,23,'finish');return (await C.read(e)).meta.count===2&&(await S.counts(e)).samples===667}finally{e.close()}});
await test('SIM4D3 : aperçu à usage unique et base étrangère refusée',async open=>{const d=await open(),v=await p();await R.restore(d,v,true);return await reject(()=>R.restore(d,v,true),/Aperçu/)&&await reject(()=>R.restore({name:'autre'},v,true),/Base D3/)});
const t=performance.now();let cleanup;try{const after=await R.temporaryNames();if(baseline===null||after===null)throw Error('Inventaire des bases indisponible');const added=after.filter(n=>!baseline.includes(n));cleanup={name:'SIM4D3 : aucune nouvelle base temporaire résiduelle',ok:added.length===0,metrics:{before:baseline.length,after:after.length,newResidual:added.length}}}catch(e){cleanup={name:'SIM4D3 : inventaire des bases temporaires',ok:false,error:e.message}}out.push({...cleanup,durationMs:performance.now()-t});progress(out.length);return out}
export async function runTests(progress=()=>{}){const before=await R.temporaryNames();return runRestoreTests(progress,await prior(progress),before)}
