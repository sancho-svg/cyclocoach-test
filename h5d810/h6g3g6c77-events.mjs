import {createTraceObservation} from './h6g3g6c75-observe.mjs';
import {MATCH_LIMITS as L} from './h6g3g6c74-match.mjs';
// Diagnostic géométrique passif. Aucun guidage, aucune coordonnée conservée par ce module.
const NEAR='proche du tracé', OFF='écart géométrique persistant (indicatif)', PENDING='écart à confirmer';
export function createDeviationTracker(){
 let active=false,seen=0,last=null,episode=false,nearSeen=false,returning=null,status='Prêt',counts;
 function reset(){active=false;seen=0;last=null;episode=false;nearSeen=false;returning=null;status='Prêt';counts={confirmed:0,departures:0,initial:0,returns:0,interrupted:0};}
 reset();
 const state=()=>({...counts,status,returnCount:returning?.count??0,episode});
 function interrupt(reason){if(episode)counts.interrupted++;episode=false;nearSeen=false;returning=null;last=null;status=reason;}
 function update(s,now){
  if(!s.active){if(active){interrupt('Observation arrêtée');}active=false;return state();}
  if(!active){reset();active=true;}
  const m=s.match,validTime=Number.isFinite(s.age)&&s.age>=0&&s.age*1000<L.maxAge&&Number.isFinite(now),fresh=s.evaluated>seen;
  seen=s.evaluated;
  const usable=validTime&&[NEAR,OFF,PENDING,'zone incertaine'].includes(m.status);
  if(!usable){interrupt(m.status==='attente de position'?'Attente de position':'Confirmation suspendue : '+m.status);return state();}
  if(!fresh)return state();
  const ts=now-s.age*1000;
  if(last!==null&&(ts<=last||ts-last>=L.maxAge)){interrupt('Continuité interrompue');}
  last=ts;
  if(m.status===OFF){
   returning=null;
   if(!episode){episode=true;counts.confirmed++;if(nearSeen)counts.departures++;else counts.initial++;}
   status='Écart confirmé (géométrique)';
  }else if(m.status===NEAR&&m.candidates===1&&Number.isFinite(m.progress)){
   if(episode){
    if(!returning)returning={count:0,since:ts};returning.count++;
    if(returning.count>=L.offCount&&ts-returning.since>=L.offTime){counts.returns++;episode=false;returning=null;nearSeen=true;status='Retour confirmé (géométrique)';}
    else status='Retour à confirmer';
   }else{nearSeen=true;if(status!=='Retour confirmé (géométrique)')status='Proche du tracé';}
  }else{
   returning=null;status=m.status===PENDING?(episode?'Écart confirmé auparavant ; nouvel écart à confirmer':'Écart à confirmer'):'Zone incertaine : aucune décision';
  }
  return state();
 }
 return {update,state,reset};
}
export function createDeviationObservation(opts={}){
 const tracker=createDeviationTracker(),now=opts.now??(()=>Date.now());
 let current;
 const base=createTraceObservation({...opts,now,publish:s=>{current={...s,events:tracker.update(s,now())};opts.publish?.(current);}});
 const state=()=>({...base.state(),events:tracker.state()});
 return {start:item=>{if(base.state().active)return false;tracker.reset();return base.start(item);},stop:base.stop,tick:base.tick,state,resetDiagnostic:()=>{if(!base.state().active){tracker.reset();opts.publish?.(state());}}};
}
