import {createMatcher,MATCH_LIMITS} from './h6g3g6c74-match.mjs';
import {createGPSObserver} from './h6g3g6c732-gps.mjs';
// C75 : adaptation GPX en lecture seule. Pas de raccordement, de voix, de stockage ni de réseau.
export function matcherForGPX(item){
 if(!item||!['trace','itineraire'].includes(item.type)||!Array.isArray(item.segments))throw Error('Tracé GPX non reconnu.');
 let count=0;
 const parts=item.segments.map(seg=>{
  if(!Array.isArray(seg)||seg.length<2)throw Error('Segment incomplet : observation refusée.');
  count+=seg.length;if(count>100000)throw Error('Trop de points.');
  return seg.map(p=>({latitude:p?.lat,longitude:p?.lon}));
 });
 return createMatcher(parts);
}
const blank=status=>({status,distance:null,progress:null,remaining:null,part:null,candidates:0,offCount:0});
export function createTraceObservation({geo,now=()=>Date.now(),visible=()=>true,secure=true,publish=()=>{}}={}){
 let matcher=null,result=blank('GPS arrêté'),prev=null,stats={received:0,accepted:0,rejected:0,errors:0,stale:0},evaluated=0,total=null;
 let active=false,accuracy=null,age=null,message='Prêt. GPS arrêté.';
 const state=()=>({active,message,accuracy,age,total,evaluated,...stats,match:{...result}});
 function emit(){publish(state());}
 function update(s){
  active=s.active;message=s.status;stats={received:s.received,accepted:s.accepted,rejected:s.rejected,errors:s.errors,stale:s.stale};
  accuracy=age=null;
  if(!s.active){matcher=null;prev=null;total=null;result=blank('GPS arrêté');emit();return;}
  if(!matcher){result=blank('Tracé indisponible');emit();return;}
  const error=prev&&(s.errors>prev.errors||s.stale>prev.stale);
  const rejected=prev&&(s.rejected>prev.rejected||s.errors>prev.errors||s.stale>prev.stale);
  const fresh=prev&&s.accepted>prev.accepted;
  prev={...stats};
  if(rejected){matcher.reset();result=blank(error?'signal indisponible':'position inutilisable');}
  else if(fresh&&s.fix){
   if(s.fix.timestamp>now()||now()-s.fix.timestamp>=MATCH_LIMITS.maxAge){matcher.reset();result=blank('position inutilisable');}
   else{result=matcher.push(s.fix,now());evaluated++;}
  }else if(!s.fix||now()-s.fix.timestamp>=MATCH_LIMITS.maxAge){
   if(!s.fix&&!s.received&&!s.errors)result=blank('attente de position');
   else if(result.status!=='position inutilisable'&&result.status!=='signal indisponible'){matcher.reset();result=blank('signal indisponible');}
  }else if(!rejected&&result.status!=='position inutilisable'&&result.status!=='signal indisponible')result=matcher.tick(now());
  if(s.fix&&!rejected&&s.fix.timestamp<=now()&&now()-s.fix.timestamp<MATCH_LIMITS.maxAge&&result.status!=='position inutilisable'&&result.status!=='signal indisponible'){
   accuracy=s.fix.accuracy;age=(now()-s.fix.timestamp)/1000;
  }
  // Le moteur C74 ne change pas ; seul le libellé de l'observation réelle est adapté.
  if(result.status==='écart persistant simulé')result={...result,status:'écart géométrique persistant (indicatif)'};
  emit();
 }
 const observer=createGPSObserver({geo,now,visible,secure,publish:update});
 function start(item){
  if(active)return false;
  try{matcher=matcherForGPX(item);}catch(e){message='Observation refusée : '+e.message;result=blank('Tracé inutilisable');total=null;emit();return false;}
  total=matcher.total;prev={received:0,accepted:0,rejected:0,errors:0,stale:0};evaluated=0;result=blank('attente de position');
  return observer.start();
 }
 return {start,stop:reason=>observer.stop(reason),tick:()=>observer.tick(),state};
}
