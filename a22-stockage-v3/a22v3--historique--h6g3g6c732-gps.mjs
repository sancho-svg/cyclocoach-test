import {createMotionObserver} from './a22v3--historique--h6g3g6c732-motion.mjs';
// Observation locale uniquement. Pas de stockage, réseau, navigation ni activité sportive.
export const GPS_LIMITS=Object.freeze({maxAccuracy:30,maxAge:15000,futureTolerance:2000,timeout:20000});
export const GPS_OPTIONS=Object.freeze({enableHighAccuracy:true,maximumAge:0,timeout:GPS_LIMITS.timeout});
export function inspectFix(position,now){
 const c=position?.coords,t=position?.timestamp;
 if(!Number.isFinite(now)||!c||!Number.isFinite(t)||!Number.isFinite(c.latitude)||!Number.isFinite(c.longitude)||Math.abs(c.latitude)>90||Math.abs(c.longitude)>180||!Number.isFinite(c.accuracy)||c.accuracy<=0)return {quality:'invalide'};
 const age=now-t;if(age < -GPS_LIMITS.futureTolerance)return {quality:'invalide'};
 if(age>=GPS_LIMITS.maxAge)return {quality:'périmée'};
 if(c.accuracy>GPS_LIMITS.maxAccuracy)return {quality:'imprécise',accuracy:c.accuracy};
 return {quality:'acceptable pour observation',fix:{latitude:c.latitude,longitude:c.longitude,accuracy:c.accuracy,timestamp:t},accuracy:c.accuracy};
}
export function createGPSObserver({geo,now=()=>Date.now(),publish=()=>{},visible=()=>true,secure=true}={}){
 let active=false,watch=null,epoch=0,fix=null,lastTimestamp=-Infinity,accuracy=null,status='Prêt. GPS arrêté.',quality='—',started=0;
 const motion=createMotionObserver();
 const freshStats=()=>({received:0,accepted:0,rejected:0,errors:0,stale:0,reasons:{ordre:0,invalide:0,périmée:0,imprécise:0,saut:0}});
 let stats=freshStats();
 function reject(reason){stats.rejected++;stats.reasons[reason]++;}
 const state=()=>({active,status,quality,accuracy,fix:fix?{...fix}:null,seconds:active?Math.max(0,Math.floor((now()-started)/1000)):0,...stats,reasons:{...stats.reasons},motion:motion.state(),diagnostic:motion.diagnostic()});
 const emit=()=>publish(state());
 function clearFix(){fix=null;accuracy=null;}
 function stop(reason='Observation terminée. GPS libéré.'){
  const previous=watch;active=false;epoch++;watch=null;clearFix();motion.reset('—');lastTimestamp=-Infinity;quality='—';status=reason;
  if(previous!==null){try{geo?.clearWatch(previous);}catch{status='Arrêt demandé ; libération non confirmée par le navigateur.';}}emit();
 }
 function start(){
  if(active)return false;
  if(!secure||!geo||typeof geo.watchPosition!=='function'||typeof geo.clearWatch!=='function'){stop('Géolocalisation indisponible dans ce contexte.');return false;}
  if(!visible()){stop('Page masquée : départ refusé.');return false;}
  clearFix();lastTimestamp=-Infinity;stats=freshStats();motion.begin();active=true;started=now();quality='—';status='Recherche de position…';const token=++epoch;emit();
  try{
   const id=geo.watchPosition(p=>{
    if(!active||token!==epoch)return;
    if(!visible()){stop('Page masquée : observation arrêtée.');return;}
    stats.received++;motion.tick(now());
    const result=inspectFix(p,now());
    if(Number.isFinite(p?.timestamp)&&p.timestamp<=lastTimestamp){reject('ordre');emit();return;}
    clearFix();quality=result.quality;accuracy=result.accuracy??null;
    if(result.fix){const m=now()-result.fix.timestamp>=5000?(motion.interrupt('Position trop ancienne pour estimer le déplacement'),{ok:true}):motion.push(result.fix);lastTimestamp=result.fix.timestamp;if(m.ok){fix=result.fix;stats.accepted++;status='Position reçue. Observation uniquement.';}else{reject(m.reason);accuracy=null;quality='saut rejeté';status='Position incohérente : estimation suspendue.';}}
    else{reject(result.quality);motion.interrupt('Position non utilisable');if(result.quality==='imprécise')lastTimestamp=p.timestamp;status='Position non utilisable : '+result.quality+'.';}emit();
   },e=>{
    if(!active||token!==epoch)return;stats.errors++;clearFix();motion.interrupt('Signal indisponible');quality='—';
    if(e?.code===1){stop('Autorisation refusée ou révoquée. GPS arrêté.');return;}
    status=e?.code===3?'Délai de réception dépassé. En attente de signal.': 'Position indisponible. En attente de signal.';emit();
   },{...GPS_OPTIONS});
   if(active&&token===epoch)watch=id;else geo.clearWatch(id);
   return active;
  }catch{stop('Démarrage GPS impossible. Vérifie les autorisations du navigateur.');return false;}
 }
 function tick(){if(!active)return;if(!visible()){stop('Page masquée : observation arrêtée.');return;}motion.tick(now());if(fix&&now()-fix.timestamp>=GPS_LIMITS.maxAge){clearFix();motion.interrupt('Signal périmé');quality='périmée';stats.stale++;status='Signal non actualisé depuis au moins 15 s. En attente.';}emit();}
 return {start,stop,tick,state};
}
