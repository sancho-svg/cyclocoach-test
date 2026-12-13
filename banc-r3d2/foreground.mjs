// R3D2 — foreground-only fixture driver. No persistent secret or background execution.
export function createForeground({mode,scheduler,getPass,visible,intervalMs,clock=Date.now,timers=globalThis,active=()=>true,onResult=()=>{}}){
 if(mode!=='simulation'||typeof scheduler?.request!=='function'||typeof getPass!=='function'||typeof visible!=='function'||!Number.isSafeInteger(intervalMs)||intervalMs<1||intervalMs>3600000)throw Error('Configuration fictive invalide');
 let phase='new',timer=null,running=false,queue=[],periodic=false;
 const allowed=()=>phase!=='closed'&&active()&&visible();
 const emit=(reason,result)=>{try{onResult({reason,...result})}catch{}return result};
 const clear=()=>{if(timer!==null){timers.clearInterval(timer);timer=null}};
 async function drain(){if(running)return;running=true;try{while(queue.length){const {reason,resolve}=queue.shift();let result;try{if(!allowed())result={status:'inactive'};else{const pass=await getPass();if(!allowed())result={status:'inactive'};else if(typeof pass!=='string'||pass.length<16)result={status:'locked'};else result=await scheduler.request({reason,now:clock(),pass,active:allowed});}}catch{result={status:'failed'}}if(reason==='periodic')periodic=false;resolve(emit(reason,result));}}finally{running=false;}}
 function enqueue(reason){if(!allowed())return Promise.resolve(emit(reason,{status:'inactive'}));if(reason==='periodic'&&periodic)return Promise.resolve({status:'coalesced'});if(queue.length>=32&&reason!=='stop')return Promise.resolve(emit(reason,{status:'queue-full'}));if(reason==='periodic')periodic=true;return new Promise(resolve=>{queue.push({reason,resolve});void drain()});}
 function start(){if(phase!=='new')throw Error('Déjà démarré');phase='open';timer=timers.setInterval(()=>{if(phase==='open'&&allowed())void enqueue('periodic')},intervalMs);return enqueue('startup')}
 function change(){if(phase!=='open')return Promise.resolve({status:'inactive'});return enqueue('change')}
 function stop(){if(phase!=='open')return Promise.resolve({status:'inactive'});phase='stopping';clear();return enqueue('stop').finally(()=>{if(phase!=='closed')phase='stopped'})}
 function close(){phase='closed';clear();for(const q of queue.splice(0))q.resolve(emit(q.reason,{status:'inactive'}));periodic=false;}
 return Object.freeze({start,change,stop,close});
}
