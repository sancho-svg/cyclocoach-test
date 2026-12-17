// R21I. Pure policy for an optional remembered connection. No I/O, credentials,
// OAuth calls or UI. A generation identifies a local state transition only.
// An eventual client must serialize decisions across tabs, use trusted storage
// and commit a new credential pair atomically before reporting ROTATED.
const valid=n=>Number.isSafeInteger(n)&&n>=0;
const margin=60000;
export const initial=()=>Object.freeze({phase:'off',generation:0,at:0,accessUntil:0,refreshUntil:0});
const live=(state,now)=>state.accessUntil>now+margin;
const renewable=(state,now)=>state.refreshUntil>now+margin;
function lease(e,now){
 return e.eu===true&&e.scopeVerified===true&&e.limitedToReads===true&&
  valid(e.accessUntil)&&valid(e.refreshUntil)&&live(e,now)&&renewable(e,now);
}
export function decide(state,e,now){
 const emit=(action,next=state)=>Object.freeze({action,state:Object.freeze(next)});
 const clear=phase=>({...initial(),phase,generation:state.generation+1,at:valid(now)?now:0});
 if(e.type==='DISCONNECT')return emit(state.phase==='off'?'NONE':'STOP_AND_REVOKE',clear('off'));
 if(!valid(now)||now<state.at)return emit('CHECK_CLOCK');
 const phase=state.phase;
 const set=(phase,extras={})=>({...state,phase,at:now,...extras});
 const hold=()=>emit('REVIEW',clear('uncertain'));
 if(e.type==='CONNECT'){
  if(!['off','ended'].includes(phase)||e.optIn!==true||e.isolated!==true||e.protectedStore!==true||e.online!==true)
   return emit('NONE');
  return emit('LOGIN',clear('connecting'));
 }
 if(['OPEN','MANUAL'].includes(e.type)){
  if(e.online!==true)return emit('LOCAL_ONLY');
  if(['off','ended'].includes(phase))return emit('OFFER_CONNECTION');
  if(phase==='uncertain')return emit('REVIEW');
  if(phase!=='ready')return emit('WAIT');
  if(live(state,now))return emit('READ',set('reading',{generation:state.generation+1}));
  if(!renewable(state,now))return emit('OFFER_CONNECTION',clear('ended'));
  return emit('ROTATE',set('rotating',{generation:state.generation+1}));
 }
 if(e.generation!==state.generation)return emit('IGNORE_STALE');
 if(phase==='connecting'&&e.type==='CANCELLED')return emit('LOCAL_ONLY',clear('off'));
 if(phase==='connecting'&&e.type==='GRANTED'||phase==='rotating'&&e.type==='ROTATED'){
  if(!lease(e,now)||e.committed!==true||phase==='rotating'&&e.replaced!==true)return hold();
  return emit('READY',set('ready',{accessUntil:e.accessUntil,refreshUntil:e.refreshUntil}));
 }
 if(phase==='rotating'&&e.type==='INVALID_GRANT')return emit('OFFER_CONNECTION',clear('ended'));
 if(phase==='rotating'&&e.type==='INTERRUPTED')return hold();
 if(phase==='reading'){
  if(e.type==='DENIED')return emit('OFFER_CONNECTION',clear('ended'));
  if(e.type==='DONE'||e.type==='INTERRUPTED')return emit(e.type==='DONE'?'COMPLETE':'LOCAL_ONLY',set('ready'));
 }
 return emit('NONE');
}
