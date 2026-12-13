// R3D1: foreground backup coordinator for isolated simulations. No stored secret, timer or network.
import {sealCombined} from '../banc-r3c6/combined.mjs';
const fail=m=>{throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function createScheduler({mode,scope,locks,capture,rotation,backup,intervalMs}){
 if(mode!=='simulation'||!/^cyclocoach\.r3d1\.test\.[a-f0-9-]{36}$/.test(scope)||!Number.isSafeInteger(intervalMs)||intervalMs<1||typeof locks?.request!=='function')fail('Configuration fictive invalide');
 let checked=null;
 async function request({reason,now,pass,active=()=>true}){
  if(!['startup','change','periodic','stop'].includes(reason)||!Number.isSafeInteger(now)||now<0)fail('Déclencheur invalide');
  if(!active())fail('Interruption');
  return locks.request(scope,{mode:'exclusive',ifAvailable:true},async lock=>{
   if(!lock)return {status:'busy'};
   if(!active())fail('Interruption');
   if(reason==='periodic'&&checked!==null&&now>=checked&&now-checked<intervalMs)return {status:'deferred'};
   if(typeof pass!=='string'||pass.length<16||pass.length>1024)fail('Phrase secrète requise');
   const before=await rotation.read(),pair=await capture(active),doc=pair.document(),manifest=pair.catalogue.manifest();
   if(!active())fail('Interruption');
   if(before.revision){const last=await rotation.preview(before.revision,pass);
    if(last.generation===doc.generation&&same(last.document(),doc.state)&&same(last.manifest(),manifest)){
     if((await rotation.read()).revision!==before.revision||!active())fail('État modifié');checked=now;return {status:'unchanged',revision:before.revision};
    }
   }
   const blob=await sealCombined(pair,pass,pass,backup,active);
   const result=await rotation.save(blob,pass,before.revision,{active});
   if(result.status!=='saved')fail('Sauvegarde non confirmée');
   checked=now;return result;
  });
 }
 return Object.freeze({request});
}
