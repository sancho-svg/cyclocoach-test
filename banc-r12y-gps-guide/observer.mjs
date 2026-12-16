// Explicit local-only GPS observation. No route matching, no coordinate export.
import {createCoursePresentation} from '../banc-r12w-cap/course.mjs';
import {rejectReason,makeReasons} from './reasons.mjs';
export function createObserver({geo,now=()=>Date.now(),visible=()=>true,publish=()=>{}}={}){
 let active=false,epoch=0,id=null,model=createCoursePresentation(),state=model.tick(now()),previous=null,lastAccepted=null;
 const fresh=()=>({received:0,usable:0,held:0,errors:0,changes45:0,reversals135:0,rejections:makeReasons(),lastRejection:null});
 let stats=fresh(),status='idle';
 const snapshot=()=>({active,status,...stats,rejections:{...stats.rejections},presentation:{...state}});
 const emit=()=>publish(snapshot());
 function stop(reason='stopped'){
  const old=id;id=null;active=false;epoch++;status=reason;state={...state,current:false,status:state.cap===null?'unknown':'held'};
  if(old!==null)try{geo.clearWatch(old)}catch{status='clear-unconfirmed'}
  emit();return snapshot();
 }
 function start(){
  if(active)return false;
  if(!visible()||typeof geo?.watchPosition!=='function'||typeof geo?.clearWatch!=='function'){status='unavailable';emit();return false}
  model=createCoursePresentation();state=model.tick(now());previous=null;lastAccepted=null;stats=fresh();active=true;status='waiting';const token=++epoch;emit();
  try{
   const watch=geo.watchPosition(p=>{
    if(!active||token!==epoch)return;
    if(!visible()){stop('hidden');return}
    stats.received++;const at=now(),reason=rejectReason(p,at,lastAccepted);state=model.update(p,at);
    if(state.current){lastAccepted=p.timestamp;stats.lastRejection=null;stats.usable++;status='tracking';if(previous!==null){const d=Math.abs(((state.cap-previous+540)%360)-180);if(d>=45)stats.changes45++;if(d>=135)stats.reversals135++}previous=state.cap}
    else{stats.held++;stats.lastRejection=reason??'other';stats.rejections[stats.lastRejection]++;previous=null;status='uncertain'}emit();
   },e=>{if(!active||token!==epoch)return;stats.errors++;previous=null;state=model.update(null,now());if(e?.code===1){stop('denied');return}status='signal-unavailable';emit()},{enableHighAccuracy:true,maximumAge:0,timeout:15000});
   if(active&&token===epoch)id=watch;else geo.clearWatch(watch);
   return active;
  }catch{stop('start-failed');return false}
 }
 function tick(){if(!active)return snapshot();if(!visible())return stop('hidden');state=model.tick(now());if(!state.current){previous=null;if(status==='tracking')status='stale'}emit();return snapshot()}
 return {start,stop,tick,snapshot};
}
