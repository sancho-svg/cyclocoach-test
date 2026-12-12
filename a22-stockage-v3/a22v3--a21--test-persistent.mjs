import {createPersistent} from './a22v3--a21--persistent.mjs';
import {B,registry,doc,f,input,opt} from './a22v3--a21--fixtures.mjs';
const p=createPersistent({mode:'simulation',backup:B});
const pass='simulation-test-phrase-2026';
const ok=(b,m='Assertion non satisfaite')=>{if(!b)throw Error(m)},eq=(a,b)=>ok(JSON.stringify(a)===JSON.stringify(b),'Différence'),reject=async fn=>{let failed=false;try{await fn()}catch{failed=true}ok(failed,'Refus attendu')};
const checks=[],handles=new Set(),names=new Set();
const test=async(name,fn)=>{try{await fn();checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}document.querySelector('#progress').textContent=`${checks.length} contrôles exécutés`};
async function open(name='cyclocoach.a21.test.'+crypto.randomUUID()){names.add(name);const d=await p.open(name);handles.add(d);return d}
function close(d){p.close(d);handles.delete(d)}
const commit=(db,g,kind,args,options)=>p.commit(db,g,kind,args,options);
let d,source,fitId,blob,copy;
export async function run(){checks.length=0;names.clear();handles.clear();d=source=fitId=blob=copy=undefined;try{
 await test('Base historique interdite',()=>reject(()=>p.open('cyclocoach-real')));
 d=await open();await test('Base de simulation vide',async()=>eq(await p.read(d),{generation:0,state:await B.empty()}));
 await test('Import FIT fictif atomique',async()=>{source=await commit(d,0,'advance',[{kind:'fit',mode:'simulation',buffer:f({elapsed:200})}]);ok(source.generation===1);fitId=source.state.document.history.base.registry.events[0].id;ok(typeof fitId==='string');eq(await p.read(d),{generation:1,state:source.state})});
 const note=(rpe=3)=>({mode:'simulation',sourceId:fitId,recordedMs:Date.parse('2026-12-13T18:00:00Z'),rpe,fatigue:2,note:'Fictif A21',reason:'Saisie test',confirmed:true});
 await test('Saisie journal et historique',async()=>{await commit(d,1,'record',[note()]);await commit(d,2,'record',[note(5)]);source=await p.read(d);ok(source.generation===3);eq(source.state.document.notes.map(n=>n.rpe),[3,5])});
 await test('Fermeture et réouverture de la base',async()=>{const name=d.name;close(d);d=await open(name);eq(await p.read(d),source)});
 await test('Révision périmée refusée',()=>reject(()=>commit(d,2,'record',[note(8)])));
 await test('Transaction annulée : état exact conservé',async()=>{await reject(()=>commit(d,3,'record',[note(7)],{abort:true}));eq(await p.read(d),source)});
 await test('Écritures concurrentes : un seul gagnant',async()=>{const second=await open(d.name);const rr=await Promise.allSettled([commit(d,3,'record',[note(6)]),commit(second,3,'record',[note(8)])]);ok(rr.filter(x=>x.status==='fulfilled').length===1);source=await p.read(d);ok(source.generation===4);ok(source.state.document.notes.length===3);close(second)});
 await test('Capture rapport conservée',async()=>{await commit(d,4,'capture',[fitId,{confirmed:true,reason:'Rapport fictif',gridRecord:null,prescription:null}]);source=await p.read(d);ok(source.generation===5);ok(source.state.document.history.records.length===1)});
 await test('Export chiffré A20 authentifié',async()=>{blob=await p.exportBackup(d,pass,pass);eq(await B.decode(blob,pass),source.state)});
 copy=await open();await test('Mot de passe incorrect : destination intacte',async()=>{await reject(()=>p.preview(copy,blob,'incorrect-test-phrase-2026'));ok((await p.read(copy)).generation===0)});
 await test('Aperçu et annulation',async()=>{const a=await p.preview(copy,blob,pass);ok(a.notes===3&&a.rapports===1&&a.originaux===1);await reject(()=>p.restore(copy,a.token,false));ok(p.cancel(copy,a.token));await reject(()=>p.restore(copy,a.token,true));ok((await p.read(copy)).generation===0)});
 await test('Aperçu associé à une seule connexion',async()=>{const a=await p.preview(copy,blob,pass),other=await open(copy.name);await reject(()=>p.restore(other,a.token,true));ok(!p.cancel(other,a.token));close(other);ok(p.cancel(copy,a.token))});
 await test('Restauration annulée sans écriture',async()=>{const a=await p.preview(copy,blob,pass);await reject(()=>p.restore(copy,a.token,true,{abort:true}));ok((await p.read(copy)).generation===0)});
 await test('Destination modifiée après aperçu',async()=>{const other=await open(),a=await p.preview(other,blob,pass),b=await p.preview(other,blob,pass);await p.restore(other,a.token,true);await reject(()=>p.restore(other,b.token,true));ok((await p.read(other)).generation===1)});
 await test('Restauration exacte et FIT original',async()=>{const a=await p.preview(copy,blob,pass),r=await p.restore(copy,a.token,true);ok(r.generation===1);eq(r.state,source.state);const orig=x=>registry.original(x.document.history.base.registry,fitId);eq([...new Uint8Array(await orig(r.state))],[...new Uint8Array(await orig(source.state))]);eq(await p.generate(copy,input,opt),await p.generate(d,input,opt))});
 await test('Destination occupée protégée',()=>reject(()=>p.preview(copy,blob,pass)));
 await test('Aperçu périmé après fermeture',async()=>{let other=await open();const a=await p.preview(other,blob,pass),name=other.name;close(other);other=await open(name);await reject(()=>p.restore(other,a.token,true));ok((await p.read(other)).generation===0)});
 await test('Archive vide restaurée : génération consommée',async()=>{const other=await open(),empty=await B.empty(),b=await B.seal(empty,pass,pass),a=await p.preview(other,b,pass);await p.restore(other,a.token,true);eq(await p.read(other),{generation:1,state:empty});await reject(()=>p.preview(other,b,pass))});
 }catch(e){checks.push({name:'Exécution globale',ok:false,error:String(e)})}finally{for(const d of [...handles])close(d);for(const n of names)try{await new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(n);r.onsuccess=ok;r.onerror=()=>no(r.error);r.onblocked=()=>no(Error('Nettoyage bloqué'))})}catch(e){checks.push({name:'Nettoyage base de test',ok:false,error:String(e)})}}
 return {mode:'simulation',environment:'browser IndexedDB',passed:checks.filter(c=>c.ok).length,total:checks.length,tests:checks};}
