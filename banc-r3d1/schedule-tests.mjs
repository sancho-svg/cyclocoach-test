import {B,f} from '../a22-stockage-v3/a22v3--a21--fixtures.mjs';
import {createScheduler} from './schedule.mjs';import {createRotation,openRotation,removeRotation} from '../banc-r3c6/rotation.mjs';
const pass='phrase-fictive-R3D1-2026',ok=x=>{if(!x)throw Error('Assertion non satisfaite')},eq=(a,b)=>ok(JSON.stringify(a)===JSON.stringify(b)),reject=async fn=>{let bad=false;try{await fn()}catch{bad=true}ok(bad)};
export async function runTests({active=()=>true,progress=()=>{},locks=globalThis.navigator?.locks,open=n=>openRotation(indexedDB,n),remove=n=>removeRotation(indexedDB,n)}={}){
 const checks=[],name='cyclocoach.r3c5.test.'+crypto.randomUUID(),scope='cyclocoach.r3d1.test.'+crypto.randomUUID();let port,rot,scheduler,generation=0,state=await B.empty(),captures=0;
 const pair=()=>({document:()=>({generation,state:structuredClone(state)}),catalogue:{selection:()=>[],manifest:()=>[],blocks:0,bytes:0}});
 const make=over=>createScheduler({mode:'simulation',scope,locks,capture:async a=>{if(!a())throw Error('Interruption');captures++;return pair()},rotation:rot,backup:B,intervalMs:300000,...over});
 const call=(reason,now,over)=>scheduler.request({reason,now,pass,active,...over});const rev=async()=> (await rot.read()).revision;
 const check=async(name,fn)=>{if(!active())throw Error('Interruption');progress(name);try{await fn();if(!active())throw Error('Interruption');checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 try{port=await open(name);rot=createRotation({port,backup:B});scheduler=make();
 await check('Configuration réelle et délai invalide refusés',async()=>{await reject(()=>make({mode:'real'}));await reject(()=>make({intervalMs:0}));await reject(()=>make({locks:null}));eq(await rev(),0)});
 await check('Démarrage : première archive authentifiée',async()=>{eq((await call('startup',1000)).status,'saved');eq(await rev(),1);eq((await rot.preview(1,pass)).document(),state)});
 await check('Période non échue : aucune capture',async()=>{const n=captures;eq((await call('periodic',2000)).status,'deferred');eq(captures,n);eq(await rev(),1)});
 await check('Période échue sans modification : aucune rotation',async()=>{eq((await call('periodic',301000)).status,'unchanged');eq(await rev(),1)});
 await check('Nouvelle donnée : sauvegarde immédiate vérifiée',async()=>{state=(await B.advance(state,state.revision,{kind:'fit',mode:'simulation',buffer:f({elapsed:200})})).state;generation++;eq((await call('change',302000)).status,'saved');eq(await rev(),2);eq((await rot.preview(2,pass)).document(),state)});
 await check('Arrêt sans modification : aucune génération superflue',async()=>{eq((await call('stop',303000)).status,'unchanged');eq(await rev(),2)});
 await check('Phrase incorrecte ou absente : générations intactes',async()=>{await reject(()=>call('change',304000,{pass:'incorrect-test-phrase'}));await reject(()=>call('change',304000,{pass:''}));eq(await rev(),2)});
 await check('Interruption : aucune sauvegarde',async()=>{await reject(()=>call('stop',305000,{active:()=>false}));eq(await rev(),2)});
 await check('Verrou occupé : aucun accès au stockage',async()=>{let enter,release;const entered=new Promise(r=>enter=r),hold=new Promise(r=>release=r);const running=locks.request(scope,{mode:'exclusive'},async()=>{enter();await hold});try{await entered;const n=captures;eq((await call('stop',306000)).status,'busy');eq(captures,n)}finally{release();await running}eq(await rev(),2)});
 await check('Réouverture : déduplication par archive authentifiée',async()=>{port.close();port=await open(name);rot=createRotation({port,backup:B});scheduler=make();eq((await call('startup',307000)).status,'unchanged');eq(await rev(),2)});
 await check('Horloge reculée : contrôle non supprimé',async()=>{const n=captures;eq((await call('periodic',100)).status,'unchanged');eq(captures,n+1);eq(await rev(),2)});
 await check('Échec transactionnel : aucune fausse confirmation, nouvel essai possible',async()=>{state=(await B.advance(state,state.revision,{kind:'fit',mode:'simulation',buffer:f({elapsed:300})})).state;generation++;const bad=createRotation({port:{...port,cas:async()=>{throw Error('Échec injecté')}},backup:B});scheduler=make({rotation:bad});await reject(()=>call('stop',400000));eq(await rev(),2);scheduler=make();eq((await call('stop',401000)).status,'saved');eq(await rev(),3);eq((await rot.preview(3,pass)).document(),state)});
 }catch(e){checks.push({name:'Exécution globale',ok:false,error:String(e)})}finally{let clean=true;try{port?.close()}catch{clean=false}try{await remove(name)}catch{clean=false}checks.push({name:'Nettoyage de la seule base fictive créée',ok:clean})}return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length,expected:13};
}
