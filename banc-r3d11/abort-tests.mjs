import {createGuardedScheduler} from '../banc-r3d8/guarded-save.mjs';
import {createRotation,openRotation,removeRotation,signature} from '../banc-r3c6/rotation.mjs';
import {B,f} from '../a22-stockage-v3/a22v3--a21--fixtures.mjs';
const pass='phrase-fictive-R3D11-2026',ok=x=>{if(!x)throw Error('Assertion non satisfaite')},eq=(a,b)=>ok(JSON.stringify(a)===JSON.stringify(b));
export async function runTests({active=()=>true,progress=()=>{},locks=globalThis.navigator?.locks,open=n=>openRotation(indexedDB,n),remove=n=>removeRotation(indexedDB,n)}={}){
 const checks=[],name='cyclocoach.r3c5.test.r3d11-'+crypto.randomUUID(),scope='cyclocoach.r3d1.test.'+crypto.randomUUID();let port,rot,scheduler,state=await B.empty(),generation=0,baseline,abort=false,attempts=0,created=false;
 const check=async(name,fn)=>{if(!active())throw Error('Interruption');progress(name);try{await fn();if(!active())throw Error('Interruption');checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 const capture=async()=>({document:()=>({generation,state:structuredClone(state)}),catalogue:{selection:()=>[],manifest:()=>[],blocks:0,bytes:0}});
 const setup=()=>{rot=createRotation({port,backup:B});scheduler=createGuardedScheduler({mode:'simulation',scope,locks,capture,port:{read:()=>port.read(),cas:(sig,next,flag,a)=>{attempts++;return port.cas(sig,next,abort||flag,a)}},backup:B,intervalMs:300000})};
 const call=over=>scheduler.request({reason:'change',now:generation+1,pass,active,...over});
 const advance=async elapsed=>{state=(await B.advance(state,state.revision,{kind:'fit',mode:'simulation',buffer:f({elapsed})})).state;generation++};
 const unchanged=async expected=>{const s=await rot.read();eq(signature(s),signature(expected));for(let i=0;i<s.entries.length;i++)eq(Array.from(new Uint8Array(await s.entries[i].blob.arrayBuffer())),Array.from(new Uint8Array(await expected.entries[i].blob.arrayBuffer())))};
 try{port=await open(name);created=true;setup();
 await check('Première archive : annulation réelle demandée au port transactionnel',async()=>{abort=true;const n=attempts;eq((await call({confirmFirst:true})).status,'failed');eq(attempts,n+1);eq((await rot.read()).revision,0);abort=false});
 await check('Confirmation renouvelée : première archive authentifiée',async()=>{eq((await call({confirmFirst:true})).status,'saved');eq((await rot.read()).revision,1);eq((await rot.preview(1,pass)).document(),state)});
 await check('Deuxième génération authentifiée avant essai d’annulation',async()=>{await advance(200);eq((await call()).status,'saved');baseline=await rot.read();eq(baseline.revision,2);eq((await rot.preview(2,pass)).document(),state)});
 await check('Annulation après demande d’écriture : aucun faux succès',async()=>{await advance(300);abort=true;const n=attempts;eq((await call()).status,'failed');eq(attempts,n+1);await unchanged(baseline)});
 await check('Réouverture du stockage : deux archives précédentes octet pour octet',async()=>{port.close();port=await open(name);setup();await unchanged(baseline);eq((await rot.preview(2,pass)).generation,1);eq((await rot.preview(1,pass)).generation,0)});
 await check('Seconde annulation : aucune génération fantôme',async()=>{const n=attempts;eq((await call()).status,'failed');eq(attempts,n+1);await unchanged(baseline)});
 await check('Nouvelle tentative sans annulation : une seule génération supplémentaire',async()=>{abort=false;eq((await call()).status,'saved');const after=await rot.read();eq(after.revision,3);eq(signature({revision:2,entries:after.entries.slice(0,2)}),signature(baseline));const last=await rot.preview(3,pass);eq(last.generation,generation);eq(last.document(),state)});
 await check('Réouverture finale : archive vérifiée et aucune rotation superflue',async()=>{port.close();port=await open(name);setup();eq((await call()).status,'unchanged');eq((await rot.read()).revision,3);eq((await rot.preview(3,pass)).document(),state)});
 }catch(e){checks.push({name:'Exécution globale',ok:false,error:String(e)})}finally{let clean=true;try{port?.close()}catch{clean=false}try{if(created)await remove(name)}catch{clean=false}checks.push({name:'Nettoyage de la seule base fictive créée',ok:clean})}return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length,expected:9};
}
