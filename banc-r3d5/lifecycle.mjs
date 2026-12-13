// R3D5: foreground lifecycle and conservative pending-save indicator (RAM only).
import {createAuthorized} from '../banc-r3d4/authorized.mjs';
export function createLifecycle({mode,documentPort,windowPort,...options}){
 if(mode!=='simulation'||typeof documentPort?.addEventListener!=='function'||typeof windowPort?.addEventListener!=='function')throw Error('Configuration fictive invalide');
 const driver=createAuthorized({...options,mode,visible:()=>!documentPort.hidden});
 let phase='new',requested=0,ack=0,last='none';
 const status=()=>({phase,authorization:driver.status(),pending:ack<requested,last});
 const attempt=async(fn,target=requested)=>{let r;try{r=await fn()}catch{r={status:'failed'}}if(['saved','unchanged'].includes(r.status))ack=Math.max(ack,target);last=r.status;return status()};
 const retry=()=>phase==='open'&&ack<requested?attempt(()=>driver.change()):Promise.resolve(status());
 async function unlock(pass,opts){if(!['new','open'].includes(phase))throw Error('Session inactive');await driver.unlock(pass,opts);return retry()}
 function lock(){driver.lock();return status()}
 function start(){if(phase!=='new')throw Error('Déjà démarré');phase='open';requested++;return attempt(()=>driver.start())}
 function change(){if(phase!=='open')return Promise.resolve(status());requested++;return attempt(()=>driver.change())}
 async function stop(){if(phase!=='open')return status();phase='stopping';requested++;await attempt(()=>driver.stop());if(phase!=='closed')phase='stopped';return status()}
 function hidden(){if(documentPort.hidden)lock()}
 function pagehide(e){if(e.persisted)lock();else close()}
 function close(){if(phase==='closed')return status();phase='closed';driver.close();documentPort.removeEventListener('visibilitychange',hidden);windowPort.removeEventListener('pagehide',pagehide);return status()}
 documentPort.addEventListener('visibilitychange',hidden);windowPort.addEventListener('pagehide',pagehide);
 return Object.freeze({start,change,stop,retry,unlock,lock,close,status});
}
