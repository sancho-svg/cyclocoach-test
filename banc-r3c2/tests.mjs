import {B,f} from '../a22-stockage-v3/a22v3--a21--fixtures.mjs';
import {createPersistent} from '../a22-stockage-v3/a22v3--a21--persistent.mjs';
import {createBlockStore,sha256} from './blocks.mjs';
import {capturePair} from './bridge.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),ok=x=>{if(!x)throw Error('Assertion non satisfaite')},eq=(a,b)=>ok(same(a,b)),reject=async fn=>{let bad=false;try{await fn()}catch{bad=true}ok(bad)};
export async function runTests({open,remove,unique,active=()=>true,progress=()=>{},documentPort,removeDocument}){
 const p=documentPort??createPersistent({mode:'simulation',backup:B});const rm=removeDocument??(name=>new Promise((yes,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=yes;r.onerror=()=>no(r.error);r.onblocked=()=>no(Error('Suppression bloquée'))}));
 const checks=[],names=[],docs=[],ports=[],docNames=[];let d,src,pair,store,sourceId;
 const check=async(name,fn)=>{if(!active())throw Error('Interruption');progress(name);try{await fn();if(!active())throw Error('Interruption');checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 const openDoc=async()=>{const name='cyclocoach.a21.test.r3c2-'+crypto.randomUUID();docNames.push(name);const x=await p.open(name);docs.push(x);return x};
 const cap=over=>capturePair({readDocument:()=>p.read(d),validateDocument:B.validate,port:src,active,...over});
 const note={mode:'simulation',recordedMs:Date.parse('2026-12-13T18:00:00Z'),rpe:3,fatigue:2,note:'Fictif R3C2',reason:'Test',confirmed:true};
 try{d=await openDoc();const n=unique();names.push(n);src=await open(n);ports.push(src);store=createBlockStore({mode:'simulation',port:src});
 await check('Deux bases de test vides',async()=>{const x=await cap();eq(x.document().generation,0);eq(x.catalogue.selection(),[])});
 await check('Import FIT par moteur historique A21',async()=>{const x=await p.commit(d,0,'advance',[{kind:'fit',mode:'simulation',buffer:f({elapsed:200})}]);eq(x.generation,1);sourceId=x.state.document.history.base.registry.events[0].id;ok(typeof sourceId==='string')});
 await check('Journal A20 et original GPX R3',async()=>{await p.commit(d,1,'record',[{...note,sourceId}]);const b=new TextEncoder().encode('<gpx>fictif</gpx>');await store.append('gpx1','gpx',await store.head('gpx1','gpx'),b);await store.sealOriginal('gpx1','gpx',await sha256(b));pair=await cap();eq(pair.document().generation,2);eq(pair.document().state.document.notes.length,1);eq(pair.catalogue.selection(),[{series:'gpx1',kind:'gpx'}])});
 await check('Copie immuable du document',async()=>{const x=pair.document();x.state.document.notes.length=0;eq(pair.document().state.document.notes.length,1)});
 await check('Document altéré refusé',()=>reject(()=>cap({readDocument:async()=>{const x=await p.read(d);x.state.digest='0'.repeat(64);return x}})));
 await check('Génération incohérente refusée',()=>reject(()=>cap({readDocument:async()=>({...await p.read(d),generation:-1})})));
 await check('Écriture documentaire pendant capture détectée',async()=>{await reject(()=>cap({port:{...src,snapshot:async()=>{const s=await src.snapshot();await p.commit(d,2,'record',[{...note,sourceId,rpe:5}]);return s}}}));eq((await p.read(d)).generation,3);eq(pair.document().generation,2)});
 await check('Bloc absent refusé sans modifier document',async()=>{await reject(()=>cap({port:{...src,snapshot:async()=>{const x=await src.snapshot();x.blocks.pop();return x}}}));eq((await p.read(d)).generation,3)});
 await check('Interruption refusée',()=>reject(()=>cap({active:()=>false})));
 await check('Nouvelle capture cohérente après modification',async()=>{const x=await cap();eq(x.document().generation,3);eq(x.document().state.document.notes.map(n=>n.rpe),[3,5]);eq(x.catalogue.manifest(),pair.catalogue.manifest());eq((await p.read(d)).state,x.document().state)});
 }catch(e){checks.push({name:'Exécution globale',ok:false,error:String(e)})}finally{let clean=true;for(const x of docs)try{p.close(x)}catch{clean=false}for(const x of ports)try{x.close()}catch{clean=false}for(const n of docNames)try{await rm(n)}catch{clean=false}for(const n of names)try{await remove(n)}catch{clean=false}checks.push({name:'Nettoyage des seules bases créées',ok:clean})}return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length,expected:11};
}
