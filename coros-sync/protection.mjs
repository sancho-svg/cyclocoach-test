import {callback,home} from './prepare.mjs';
// No other part of the application should fall under this registration.
export async function protect(){
 const sw=navigator.serviceWorker;
 if(!sw||!isSecureContext)return false;
 const script=home+'retour-local.js';
 const reg=await sw.register(script,{scope:callback,updateViaCache:'none'});
 if(reg.scope!==callback)return false;
 const worker=reg.installing||reg.waiting||reg.active;
 if(worker?.scriptURL!==script)return false;
 if(worker.state!=='activated'){
  const ready=await new Promise(resolve=>{
   const done=ok=>{clearTimeout(timer);worker.removeEventListener('statechange',changed);resolve(ok)};
   const changed=()=>{
    if(worker.state==='activated')done(true);
    else if(worker.state==='redundant')done(false);
   };
   const timer=setTimeout(()=>done(false),12000);worker.addEventListener('statechange',changed);changed();
  });
  if(!ready)return false;
 }
 const current=await sw.getRegistration(callback);
 return current?.scope===callback&&current.active?.scriptURL===script&&current.active.state==='activated';
}
