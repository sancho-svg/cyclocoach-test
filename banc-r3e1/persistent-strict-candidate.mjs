import {openStrict} from './idb-open-strict.mjs';
// A21 — isolated simulation only. Atomic compare-and-swap on A20 snapshot.
const M='simulation', STORE='snapshot', KEY='state', PREFIX='cyclocoach.a21.test.';
const clone=structuredClone, same=(a,b)=>JSON.stringify(a)===JSON.stringify(b), fail=m=>{throw Error(m)};
const validName=n=>typeof n==='string'&&/^cyclocoach\.a21\.test\.[a-zA-Z0-9-]{1,80}$/.test(n);
const exact=(x,keys)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join()===keys.slice().sort().join();
export function createStrictPersistent({mode,backup,factory}={}){
 if(mode!==M||!['empty','validate','record','advance','capture','generate','seal','restore','decode'].every(k=>typeof backup?.[k]==='function'))fail('Moteur A20 fictif requis');
 const handles=new WeakSet(),previews=new Map();
 const authorized=db=>{if(!handles.has(db)||!validName(db.name))fail('Base étrangère ou réelle interdite')};
 async function validate(e){if(!exact(e,['schema','generation','state'])||e.schema!==1||!Number.isSafeInteger(e.generation)||e.generation<1)fail('Enveloppe transactionnelle invalide');await backup.validate(e.state);return e;}
 const scoped=n=>typeof n==='string'&&/^cyclocoach\.a21\.test\.r3c6-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(n);
 async function open(name,intent){const db=await openStrict(factory,name,{intent,allowed:scoped,stores:[STORE]});handles.add(db);db.onversionchange=()=>close(db);return db}

 function close(db){authorized(db);for(const [k,v] of previews)if(v.db===db)previews.delete(k);handles.delete(db);db.close()}
 function tx(db,write,fn){authorized(db);return new Promise((ok,no)=>{let t,error,out;try{t=db.transaction(STORE,write?'readwrite':'readonly');t.oncomplete=()=>ok(clone(out));t.onabort=()=>no(error??t.error??Error('Transaction annulée'));t.onerror=()=>{};const s=t.objectStore(STORE),r=s.get(KEY);r.onsuccess=()=>{try{out=fn(r.result===undefined?null:r.result,s,t)}catch(e){error=e;t.abort()}}}catch(e){if(t)try{t.abort()}catch{};no(e)}})}
 async function readRaw(db){const e=await tx(db,false,x=>x);if(e!==null)await validate(e);return e}
 async function read(db){const e=await readRaw(db);return {generation:e?.generation??0,state:e?e.state:await backup.empty()}}
 function cas(db,base,next,abort=false){return tx(db,true,(raw,s,t)=>{if(!same(raw,base))fail('Destination modifiée depuis lecture');s.put(next,KEY);if(abort)t.abort();return next})}
 async function write(db,base,state,abort){const e={schema:1,generation:(base?.generation??0)+1,state:clone(state)};await validate(e);const result=await cas(db,base,e,abort);return {generation:result.generation,state:result.state}}
 async function commit(db,expected,method,args,options={}){if(!['advance','record','capture'].includes(method)||!Array.isArray(args))fail('Action interdite');const a=clone(args),abort=options.abort===true,base=await readRaw(db);if(expected!==(base?.generation??0))fail('Génération périmée');const state=base?.state??await backup.empty();const r=await backup[method](state,state.revision,...a);const next=method==='record'?r:r.state;await backup.validate(next);if(same(state,next)){await tx(db,false,raw=>{if(!same(raw,base))fail('Destination modifiée depuis lecture');return true});return {generation:expected,state:next,status:r.status??'unchanged'}}if(next.revision!==state.revision+1)fail('Révision A20 incohérente');return {...await write(db,base,next,abort),status:r.status??'added'};}
 async function exportBackup(db,pass,confirm){const r=await read(db);return backup.seal(r.state,pass,confirm)}
 async function preview(db,blob,pass){const base=await readRaw(db);if(base!==null)fail('Destination occupée');const next=await backup.decode(blob,pass);if(previews.size>=8)fail('Trop d’aperçus');authorized(db);const token=crypto.randomUUID();previews.set(token,{db,base,next});return {token,mode:M,revision:next.revision,notes:next.document.notes.length,rapports:next.document.history.records.length,originaux:next.document.history.base.registry.events.filter(x=>['fit','local'].includes(x.kind)).length}}
 async function restore(db,token,confirmed,options={}){authorized(db);if(confirmed!==true)fail('Confirmation requise');const p=previews.get(token);if(!p||p.db!==db)fail('Aperçu absent ou étranger');previews.delete(token);return write(db,p.base,p.next,options.abort===true)}
 function cancel(db,token){authorized(db);if(previews.get(token)?.db!==db)return false;return previews.delete(token)}
 return Object.freeze({createExclusive:name=>open(name,'create'),openExisting:name=>open(name,'existing'),close,read,commit,exportBackup,preview,restore,cancel,generate:async(db,...args)=>backup.generate((await read(db)).state,...args)});
}
