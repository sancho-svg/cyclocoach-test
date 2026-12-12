import {createGPSObserver} from './gpsvelo-v1-gps.mjs';
// Bilan sans coordonnées, vitesse/cap instantanés non utilisés pour le guidage.
export function createRide({geo, now=()=>Date.now(), visible=()=>true, secure=true, publish=()=>{}, maxMs=1800000}={}){
 let startAt=null,endAt=null,reason=null,rows=[],lastBucket=-1,active=false, stopping=false, final=null, latest=null;
 const summarize=s=>({received:s.received,accepted:s.accepted,rejected:s.rejected,errors:s.errors,stale:s.stale,reasons:{...s.reasons},accuracy:s.accuracy,quality:s.quality,motion:s.motion.label,speed:s.motion.speed,diagnostic:{episodes:s.diagnostic.episodes,confirmed:s.diagnostic.confirmed,returns:s.diagnostic.returns,confirmedSeconds:s.diagnostic.confirmedSeconds,maxSpeed:s.diagnostic.maxSpeed,interruptions:s.diagnostic.interruptions}});
 function report(){return {version:'GPS-VELO-v1',mode:'observation GPS réelle, sans coordonnées',startedAt:startAt===null?null:new Date(startAt).toISOString(),endedAt:endAt===null?null:new Date(endAt).toISOString(),durationSeconds:startAt===null?0:Math.max(0,((endAt??now())-startAt)/1000),active,reason,summary:final??latest,samples:rows.slice()};}
 const observer=createGPSObserver({geo,now,visible,secure,publish:s=>{latest=summarize(s);if(active&&s.active){let b=Math.floor((now()-startAt)/1000);if(b>=0&&b>lastBucket&&rows.length<1801){lastBucket=b;rows.push({second:b,...latest});}}if(active&&!s.active&&!stopping){active=false;endAt=now();reason=s.status;final=latest;}publish(report());}});
 function start(){if(active||!visible()||startAt!==null)return false;startAt=now();active=true;const ok=observer.start();if(!ok&&active){active=false;endAt=now();reason='Démarrage refusé';final=latest;}publish(report());return ok;}
 function stop(why='Arrêt volontaire'){if(!active)return;stopping=true;final=latest;active=false;endAt=now();reason=why;observer.stop();stopping=false;publish(report());}
 function tick(){if(!active)return;if(!visible())return stop('Page masquée');if(now()-startAt>=maxMs)return stop('Limite de durée');observer.tick();}
 return {start,stop,tick,report};
}
