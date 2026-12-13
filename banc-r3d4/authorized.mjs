// R3D4: foreground driver with an authorization ticket captured at enqueue, never a secret.
import {createSession} from '../banc-r3d3/session.mjs';
export function createAuthorized({mode,rotation,scheduler,ttlMs,clock=()=>performance.now(),now=Date.now,intervalMs,visible,active=()=>true,timers=globalThis,onResult=()=>{}}){
 if(typeof visible!=='function'||!Number.isSafeInteger(intervalMs)||intervalMs<1||intervalMs>3600000)throw Error('Configuration fictive invalide');
 const session=createSession({mode,rotation,scheduler,ttlMs,clock});let epoch=0,phase='new',timer=null,running=false,queue=[],periodic=false;
 const allowed=()=>phase!=='closed'&&active()&&visible();
 const emit=(reason,result)=>{const safe={status:result.status};if(Number.isSafeInteger(result.revision))safe.revision=result.revision;try{onResult({reason,...safe})}catch{}return safe};
 const clear=()=>{if(timer!==null){timers.clearInterval(timer);timer=null}};
 function lock(){epoch++;session.lock()}
 async function unlock(pass,options){if(!allowed()||phase==='stopping'||phase==='stopped')throw Error('Session inactive');lock();const token=epoch;try{const r=await session.unlock(pass,options);if(token!==epoch||!allowed()){if(token===epoch)lock();throw Error('Autorisation périmée')}return r}catch(e){if(token===epoch)lock();throw e}}
 const eligible=t=>allowed()&&t===epoch&&session.status()==='unlocked';
 async function drain(){if(running)return;running=true;try{while(queue.length){const {reason,resolve,ticket}=queue.shift();let result;try{if(!allowed())result={status:'inactive'};else if(!eligible(ticket))result={status:'locked'};else result=await session.request({reason,now:now(),active:()=>eligible(ticket)});}catch{result={status:'failed'}}if(reason==='periodic')periodic=false;resolve(emit(reason,result));}}finally{running=false;}}
 function enqueue(reason){if(!allowed())return Promise.resolve(emit(reason,{status:'inactive'}));if(session.status()!=='unlocked')return Promise.resolve(emit(reason,{status:'locked'}));if(reason==='periodic'&&periodic)return Promise.resolve({status:'coalesced'});if(queue.length>=32&&reason!=='stop')return Promise.resolve(emit(reason,{status:'queue-full'}));if(reason==='periodic')periodic=true;return new Promise(resolve=>{queue.push({reason,resolve,ticket:epoch});void drain()});}
 function start(){if(phase!=='new')throw Error('Déjà démarré');phase='open';timer=timers.setInterval(()=>{if(phase==='open'&&allowed())void enqueue('periodic')},intervalMs);return enqueue('startup')}
 function change(){return phase==='open'?enqueue('change'):Promise.resolve({status:'inactive'})}
 function stop(){if(phase!=='open')return Promise.resolve({status:'inactive'});phase='stopping';clear();return enqueue('stop').finally(()=>{if(phase!=='closed'){phase='stopped';lock()}})}
 function close(){phase='closed';clear();epoch++;session.close();for(const q of queue.splice(0))q.resolve(emit(q.reason,{status:'inactive'}));periodic=false;}
 return Object.freeze({unlock,lock,start,change,stop,close,status:session.status});
}
