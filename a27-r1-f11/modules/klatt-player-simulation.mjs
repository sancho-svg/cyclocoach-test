// F9: unified local player controller. Simulation-only, no HTMLAudioElement or hardware.
import {resolveLocalClip,prepareLocalClip} from './klatt-local.mjs';
import {resolveNavigationClip,prepareNavigationClip} from './klatt-navigation.mjs';
const navStatus=new Set(['Hors parcours.','Raccordement calculé.','Parcours retrouvé.']);
const dynamic=m=>m.type==='navigation'&&!navStatus.has(m.text);
export function createKlattPlayer({mode,getStatus,take,finish,getCandidate,readLocal,digest,port}={}){
 if(mode!=='simulation'||![getStatus,take,finish,getCandidate,readLocal,digest,port?.start,port?.stop].every(f=>typeof f==='function'))throw Error('Ports fictifs requis');
 let slot=null, serial=0, inCall=false, fault=null;
 const active=m=>{const s=getStatus();return s?.mode==='simulation'&&s.activated===false&&s.running===true&&s.active===m&&s.epoch===m.epoch&&s.cancelRequested===false;};
 const resolve=m=>dynamic(m)?resolveNavigationClip(m,getCandidate()):resolveLocalClip(m);
 const current=q=>{try{return active(q.m)&&resolve(q.m)===q.clip;}catch{return false;}};
 const invoke=f=>{const prior=inCall;inCall=true;try{return f();}finally{inCall=prior;}};
 function release(q,outcome){if(slot!==q)return false;try{const ack=invoke(()=>finish(q.m,outcome));if(!ack||ack.message!==q.m||ack.outcome!==outcome){fault='acquittement_coordinateur_absent';q.phase='blocked';return false;}}catch{fault='acquittement_coordinateur_incertain';q.phase='blocked';return false;}slot=null;return true;}
 function cancel(q){if(slot!==q||q.phase==='blocked'||q.phase==='stopping')return;
  if(q.phase==='loading'){release(q,'cancelled');return;}
  q.phase='stopping';try{invoke(()=>port.stop(q.id));}catch{fault='arret_port_incertain';}
 }
 function poll(){if(slot&&slot.phase!=='blocked'&&!current(slot))cancel(slot);return status();}
 function terminal(q,event){if(slot!==q||!['playing','stopping'].includes(q.phase)||!['ended','cancelled','error'].includes(event))return false;
  // Terminal callbacks are a port contract: they attest cessation, not merely a request.
  const valid=current(q);return release(q,q.phase==='stopping'||!valid?'cancelled':event);
 }
 async function pump(){if(inCall||fault)return false;if(slot){poll();return false;}
  let m;try{m=invoke(take);}catch{fault='prise_coordinateur_incertaine';return false;}if(!m)return false;
  const q={id:++serial,m,clip:null,phase:'loading'};slot=q;
  try{q.clip=resolve(m);}catch{}
  if(!q.clip){release(q,'error');return false;}if(!current(q)){release(q,'cancelled');return false;}
  const ports={getStatus,getCandidate,readLocal,digest};
  let result;try{result=await (dynamic(m)?prepareNavigationClip(m,ports):prepareLocalClip(m,ports));}catch{}
  if(slot!==q)return false; // old asynchronous load cannot start or finish a newer slot
  if(!current(q)){release(q,'cancelled');return false;}
  if(!result?.ok||result.clip!==q.clip){release(q,'error');return false;}
  // No await between final validation and simulated dispatch. The real port will need its own start guard.
  q.phase='playing';try{invoke(()=>port.start(Object.freeze({id:q.id,message:m,clip:q.clip,bytes:result.bytes,mode:'simulation',activated:false}),e=>terminal(q,e)));}catch{fault='demarrage_port_incertain';cancel(q);return false;}
  if(slot===q&&!current(q))cancel(q);return true;
 }
 function status(){return Object.freeze({mode:'simulation',activated:false,phase:slot?.phase??'idle',id:slot?.id??null,fault,active:slot?.m??null});}
 return Object.freeze({pump,poll,get status(){return status();}});
}
