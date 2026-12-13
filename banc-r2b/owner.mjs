// R2-B: simulation only. Injected ports; never requests GPS or Bluetooth.
// Same lock name as G2. Legacy banks that do not honor it must remain closed.
export const LOCK='cyclocoach-terrain-ble-owner-v1';
const kinds=['heart','cadence','gps'];
export async function acquire(locks){
 if(typeof locks?.request!=='function')throw Error('Web Locks indisponible');
 let resolve,reject,release;const ready=new Promise((a,b)=>{resolve=a;reject=b});
 const hold=new Promise(a=>release=a);let task;
 try{task=Promise.resolve(locks.request(LOCK,{mode:'exclusive',ifAvailable:true},async lock=>{if(!lock){reject(Error('Ressources occupées'));return;}resolve({release:async()=>{release();await task;}});await hold;}));task.catch(reject);}catch(e){reject(e);}
 return ready;
}
export function createOwner({mode,locks,ports,ingress,clock,wall}={}){
 if(mode!=='simulation'||!kinds.every(k=>ports?.[k]?.fixture===true&&typeof ports[k].subscribe==='function')||!['start','connect','disconnect','event','ingest','step','configure','resume','stop'].every(k=>typeof ingress?.[k]==='function')||typeof clock!=='function'||typeof wall!=='function')throw Error('Ports et noyau fictifs requis');
 let state='idle',lease=null,work=null,last=-1,epoch=0,stopping=false,started=false,reason=null;const slots=new Map(),gaps=[];const counts={preflight:0,forwarded:0,ignored:0,loss:0};
 function now(){const t=clock();if(!Number.isFinite(t)||t<0||t<last)throw Error('Horloge monotone invalide');last=t;return t;}
 function detachLogical(t,s){if(s.token){const token=s.token;s.token=null;ingress.disconnect(t,token);}}
 function attach(t,s){if(state==='active'&&s.open&&s.linked&&!s.token){s.token=ingress.connect(t,s.kind);s.id=0;}}
 function callback(s,type,identity,payload){if(stopping||slots.get(s.kind)!==s||!s.open||!identity||typeof identity!=='object'){counts.ignored++;return;}try{const t=now();if(type==='link'){if(s.seen.has(identity)){counts.ignored++;return;}s.seen.add(identity);if(s.token)detachLogical(t,s);s.identity=identity;s.linked=true;attach(t,s);return;}if(!s.linked||s.identity!==identity){counts.ignored++;return;}if(type==='loss'){counts.loss++;s.linked=false;s.identity=null;if(state==='active')detachLogical(t,s);return;}if(state!=='active'||!s.token){counts.preflight++;return;}const e=ingress.event(s.token,{id:++s.id,receivedAt:t,utcMs:wall(),payload,quality:type==='unknown'?'unknown':'sample'});if(ingress.ingest(t,s.token,e).forwarded)counts.forwarded++;}catch{void stop('port ou horloge invalide');}}
 async function open(){if(state!=='idle')throw Error('Ouverture unique');state='opening';work=(async()=>{try{lease=await acquire(locks);if(stopping)return;for(const kind of kinds){if(stopping)break;const s={kind,epoch:++epoch,open:true,linked:false,identity:null,seen:new WeakSet(),token:null,id:0,close:null};slots.set(kind,s);const close=await ports[kind].subscribe({link:i=>callback(s,'link',i),data:(i,p)=>callback(s,'data',i,p),unknown:i=>callback(s,'unknown',i,null),loss:i=>callback(s,'loss',i)});if(typeof close!=='function')throw Error('Nettoyage non attesté');s.close=close;}if(!stopping)state='ready';}catch{reason='Ouverture refusée';stopping=true;state='stopping';}finally{if(stopping)await cleanup();}})();await work;return report();}
 function start(config={}){if(state!=='ready'||stopping)throw Error('Départ volontaire requis');try{const t=now();ingress.start(t,config);started=true;state='active';for(const s of slots.values())attach(t,s);return report();}catch(e){void stop('Démarrage invalide');throw e;}}
 function pause(){if(state!=='active')throw Error('Séance inactive');try{const t=now();ingress.configure(t,{interrupted:true});for(const s of slots.values())s.token=null;gaps.push({start:t,end:null});state='paused';return report();}catch(e){void stop('Pause invalide');throw e;}}
 function resume(){if(state!=='paused')throw Error('Reprise volontaire requise');const t=now();ingress.configure(t,{interrupted:false});ingress.resume(t);state='active';gaps.at(-1).end=t;try{for(const s of slots.values())attach(t,s);return report();}catch(e){void stop('Reprise invalide');throw e;}}
 function poll(){if(state==='active'||state==='paused'){try{const t=now();ingress.step(t);if(state==='active'&&ingress.snapshot?.lifecycle==='paused'){for(const s of slots.values())s.token=null;gaps.push({start:t,end:null});state='paused';}}catch{void stop('Horloge ou noyau invalide');}}return report();}
 async function cleanup(){let ok=true;for(const s of slots.values()){s.open=false;s.token=null;s.linked=false;if(!s.close){ok=false;continue;}try{await s.close();}catch{ok=false;}}if(!ok){state='quarantined';return;}try{if(lease)await lease.release();lease=null;state='closed';}catch{state='quarantined';}}
 async function stop(why='Arrêt volontaire'){if(stopping)return work;stopping=true;reason=why;const was=state;state='stopping';for(const s of slots.values()){s.open=false;s.token=null;}if(started){try{ingress.stop(now());}catch{try{ingress.stop(last);}catch{reason='Arrêt du noyau non confirmé';}}}if(was==='opening')return work;work=cleanup();return work;}
 function report(){return {mode,state,reason,leaseHeld:!!lease,started,counts:{...counts},gaps:gaps.map(g=>({...g})),sources:Object.fromEntries(kinds.map(k=>[k,{linked:!!slots.get(k)?.linked,sessionAttached:!!slots.get(k)?.token}])),snapshot:started?ingress.snapshot:null};}
 return Object.freeze({open,start,pause,resume,poll,stop,report});
}
