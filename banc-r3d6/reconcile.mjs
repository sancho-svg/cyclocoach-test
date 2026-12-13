// R3D6 — read-only comparison of durable fictitious source and last authenticated archive.
import {signature} from '../banc-r3c6/rotation.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function inspectStartup({mode,scope,locks,capture,rotation,pass,active=()=>true}){
 if(mode!=='simulation'||!/^cyclocoach\.r3d1\.test\.[a-f0-9-]{36}$/.test(scope)||typeof locks?.request!=='function')throw Error('Configuration fictive invalide');
 const result=(status,needsBackup=null)=>({status,needsBackup});
 if(!active())return result('inactive');if(typeof pass!=='string'||pass.length<16||pass.length>1024)return result('locked');
 return locks.request(scope,{mode:'exclusive',ifAvailable:true},async lock=>{
  if(!lock)return result('busy');if(!active())return result('inactive');
  try{const before=await rotation.read(),a=await capture(active),doc=a.document(),manifest=a.catalogue.manifest();if(!active())return result('inactive');
   const last=before.revision?await rotation.preview(before.revision,pass):null;
   if(!active())return result('inactive');const b=await capture(active),after=await rotation.read();if(!active())return result('inactive');
   if(signature(before)!==signature(after)||!same(doc,b.document())||!same(manifest,b.catalogue.manifest()))return result('unstable');
   if(!last)return result('missing',true);
   if(doc.generation<last.generation||doc.generation===last.generation&&!same(doc.state,last.document()))return result('divergent');
   if(doc.generation>last.generation)return result('pending-document',true);
   if(!same(manifest,last.manifest()))return result('pending-blocks',true);
   return result('current',false);
  }catch{return result(active()?'unavailable':'inactive')}
 });
}
