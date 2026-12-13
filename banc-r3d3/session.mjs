// R3D3: ephemeral authorization for fictitious backup sessions. Never persist or return the phrase.
export function createSession({mode,rotation,scheduler,ttlMs,clock=()=>performance.now()}){
 if(mode!=='simulation'||!Number.isSafeInteger(ttlMs)||ttlMs<1||ttlMs>3600000||typeof rotation?.read!=='function'||typeof rotation?.preview!=='function'||typeof scheduler?.request!=='function')throw Error('Configuration fictive invalide');
 let secret=null,epoch=0,expires=0,opened=0,closed=false;
 function lock(){epoch++;secret=null;expires=0;opened=0;}
 function valid(){if(closed||secret===null)return false;const t=clock();if(!Number.isFinite(t)||t<opened||t>=expires){lock();return false}return true;}
 async function unlock(pass,{initialize=false}={}){if(closed)throw Error('Session fermée');lock();const token=epoch;if(typeof pass!=='string'||pass.length<16||pass.length>1024)throw Error('Phrase invalide');const before=await rotation.read();if(before.revision===0){if(initialize!==true)throw Error('Initialisation non confirmée')}else await rotation.preview(before.revision,pass);if(closed||epoch!==token||(await rotation.read()).revision!==before.revision||closed||epoch!==token)throw Error('Autorisation périmée');const t=clock();if(!Number.isFinite(t)||!Number.isFinite(t+ttlMs))throw Error('Horloge invalide');secret=pass;opened=t;expires=t+ttlMs;return {status:'unlocked'};}
 async function request({reason,now,active=()=>true}){if(!active()||!valid())return {status:'locked'};const token=epoch;return scheduler.request({reason,now,pass:secret,active:()=>active()&&epoch===token&&valid()});}
 function close(){closed=true;lock()}
 return Object.freeze({unlock,lock,close,request,status:()=>closed?'closed':valid()?'unlocked':'locked'});
}
