// R3D8: guard and write the same validated fixture snapshot under one cooperative lock.
import {createRotation,signature} from '../banc-r3c6/rotation.mjs';
import {sealCombined} from '../banc-r3c6/combined.mjs';
import {preservesDocument,preservesBlocks} from '../banc-r3d7/guard.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),fail=m=>{throw Error(m)};
export function createGuardedScheduler({mode,scope,locks,capture,port,backup,intervalMs,limit}){
 if(mode!=='simulation'||!/^cyclocoach\.r3d1\.test\.[a-f0-9-]{36}$/.test(scope)||typeof locks?.request!=='function'||!Number.isSafeInteger(intervalMs)||intervalMs<1)fail('Configuration fictive invalide');
 const rotation=createRotation({port,backup,limit});let checked=null;
 async function request({reason,now,pass,confirmFirst=false,active=()=>true}){
  if(!['startup','change','periodic','stop'].includes(reason)||!Number.isSafeInteger(now)||now<0)fail('Déclencheur invalide');
  if(!active())return {status:'inactive'};
  if(typeof pass!=='string'||pass.length<16||pass.length>1024)return {status:'locked'};
  return locks.request(scope,{mode:'exclusive',ifAvailable:true},async lock=>{
   if(!lock)return {status:'busy'};if(!active())return {status:'inactive'};
   if(reason==='periodic'&&checked!==null&&now>=checked&&now-checked<intervalMs)return {status:'deferred'};
   try{
    const before=await rotation.read(),expected=signature(before),pair=await capture(active),doc=pair.document(),manifest=pair.catalogue.manifest();
    if(!active())return {status:'inactive'};
    let unchanged=false;
    if(!before.revision){if(confirmFirst!==true)return {status:'first-confirmation'};}
    else{const last=await rotation.preview(before.revision,pass),old={generation:last.generation,state:last.document()},previous=last.manifest();
     if(!preservesDocument(old,doc))return {status:'document-divergent'};
     if(!await preservesBlocks(previous,pair.catalogue))return {status:'blocks-divergent'};
     unchanged=same(old,doc)&&same(previous,manifest);
    }
    const blob=unchanged?null:await sealCombined(pair,pass,pass,backup,active);
    const after=await capture(active);if(!active())return {status:'inactive'};
    if(!same(doc,after.document())||!same(manifest,after.catalogue.manifest())||signature(await rotation.read())!==expected)return {status:'unstable'};
    if(!active())return {status:'inactive'};
    if(unchanged){checked=now;return {status:'unchanged',revision:before.revision};}
    // Bind the final atomic CAS to the exact authenticated catalogue used for the guard.
    const guarded=createRotation({backup,limit,port:{read:()=>port.read(),cas:(sig,next,abort,a)=>{if(sig!==expected||!active())fail('Catalogue modifié');return port.cas(expected,next,abort,()=>active()&&a());}}});
    const result=await guarded.save(blob,pass,before.revision,{active});
    if(result.status!=='saved')fail('Sauvegarde non confirmée');checked=now;return result;
   }catch{return {status:active()?'failed':'inactive'};}
  });
 }
 return Object.freeze({request});
}
