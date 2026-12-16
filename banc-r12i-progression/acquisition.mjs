// R12I — passive live GPS with rejection classification and direction shadow. No route guidance, no coordinates in diagnostic.
import {prepareTrace} from '../banc-r12a-gps/matching.mjs';
import {createDirectionMatcher as createMatcher} from '../banc-r12h-sens/direction.mjs';
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const safeStatus=k=>({kind:k,direction:'undetermined',directionProven:false,directionGuidanceActive:false,routeGuidanceActive:false,recalculationActive:false,positionProven:false});
export function createAcquisition(item,{geo,wall=()=>Date.now(),mono=()=>performance.now(),active=()=>true,onStatus=()=>{}}={}){
 if(!geo||typeof geo.watchPosition!=='function'||typeof geo.clearWatch!=='function')throw Error('GPS indisponible');
 const model=prepareTrace(item);let matcher=null,watch=null,running=false,started=false,token=0,startMono=null,lastSignal=null,current=safeStatus('idle'),reason=null;
 const stats={callbacks:0,staleTimeouts:0,permissionErrors:0,unavailableErrors:0,timeoutErrors:0,otherErrors:0};
 function emit(x){current=x;try{onStatus({...x})}catch{}return {...current}}
 function stop(why='user-stop'){
  if(!running)return {...current};
  running=false;token++;reason=why;const id=watch;watch=null;
  if(id!==null)try{geo.clearWatch(id)}catch{}
  matcher?.gap();return emit(safeStatus('stopped'));
 }
 function permitted(){try{return active()===true}catch{return false}}
 function tick(){
  if(!running)return {...current};
  if(!permitted())return stop('conditions-changed');
  const now=mono();if(!finite(now)||now<startMono||(lastSignal!==null&&now<lastSignal))return stop('clock-invalid');
  if(now-startMono>=5400000)return stop('duration-limit');
  if(lastSignal!==null&&now-lastSignal>4000){lastSignal=null;stats.staleTimeouts++;matcher.gap();return emit(safeStatus('no-fix'))}
  return {...current};
 }
 function start(explicit){
  if(explicit!==true||started||!permitted())throw Error('Démarrage non autorisé');
  const t=mono();if(!finite(t)||t<0)throw Error('Horloge invalide');
  started=true;running=true;startMono=t;matcher=createMatcher(model);const epoch=++token;
  emit(safeStatus('waiting'));
  if(!running||epoch!==token)return;
  try{
   const id=geo.watchPosition(p=>{
    if(!running||epoch!==token)return;
    tick();if(!running||epoch!==token)return;
    const c=p?.coords;
    const now=mono();if(!finite(now)||now<startMono)return stop('clock-invalid');
    const at=wall(),age=at-p?.timestamp;
    lastSignal=now-(finite(age)&&age>=0&&age<=4000?age:0);stats.callbacks++;
    const result=matcher.observe({lat:c?.latitude,lon:c?.longitude,accuracy:c?.accuracy,t:p?.timestamp,speed:c?.speed},at);
    // Do not expose coordinates; distances are estimates from the matcher only.
    emit(result);
   },e=>{
    if(!running||epoch!==token)return;
    if(!permitted())return stop('conditions-changed');
    if(e?.code===1){stats.permissionErrors++;return stop('permission-denied')}
    if(e?.code===2)stats.unavailableErrors++;else if(e?.code===3)stats.timeoutErrors++;else stats.otherErrors++;
    lastSignal=null;matcher.gap();emit(safeStatus('no-fix'));
   },{enableHighAccuracy:true,maximumAge:0,timeout:10000});
   if(running&&epoch===token)watch=id;else try{geo.clearWatch(id)}catch{}
  }catch{stats.otherErrors++;stop('watch-error')}
 }
 return Object.freeze({start,tick,stop:()=>stop(),interrupt:()=>stop('conditions-changed'),status:()=>({...current}),summary:()=>({schema:'R12I-live-shadow-v1',started,running,stopReason:reason,...stats,matching:matcher?.summary()??null,coordinatesExported:false,routeGuidanceActive:false,recalculationActive:false,gpsAccuracyValidated:false,originalModified:false})});
}
