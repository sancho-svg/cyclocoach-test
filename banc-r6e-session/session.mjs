import {GpsRollingBridge} from '../banc-r6d-gps/gps-bridge.mjs';
import {createVoiceCoordinator} from '../banc-r6b-voix/coordinator.mjs';
import {createPlayer} from '../a27-r1-antoine-p2/player.mjs';
// Candidate only: injected ports, simulation contract, no actual GPS or audio calls here.
const validTime=n=>Number.isSafeInteger(n)&&n>=0;
export function createHydrationSession({library,port,makePlayer=createPlayer,environment}={}){
 if(typeof environment!=='function')throw Error('Environnement requis');
 const b=new GpsRollingBridge(),c=createVoiceCoordinator({mode:'simulation',eligible:()=>false,targetKey:()=>null,correction:()=>null});
 let phase='idle',reason=null,last=0,player=null,s=null,releaseGps=null,releasing=false,releaseFailed=false,subscribing=false;
 const events=[];
 const note=(type,detail)=>{if(events.length<4096)events.push({t:last,type,detail});};
 const safe=()=>{try{const e=environment();return e?.offline===true&&e.visible===true&&e.cacheOK===true&&e.screenHeld===true;}catch{return false;}};
 function release(){if(releasing||!releaseGps)return;releasing=true;const f=releaseGps;releaseGps=null;try{f();}catch{releaseFailed=true;note('fault','Libération GPS non confirmée');}}
 function settle(){if(phase!=='closing'||subscribing)return;const p=player?.status();if(!p||p.phase==='idle'&&!c.status.active){phase=releaseFailed||p?.fault?'fault':'ended';}else if(p.fault){phase='fault';}}
 function stop(why='Arrêt volontaire'){
  if(phase!=='active')return false;
  phase='closing';reason=why;b.stop(last);s={...s,...b.view(last),t:last/1000};c.stop(s);note('stop',why);
  release();try{player?.poll();}catch{note('fault','Arrêt audio non confirmé');}
  settle();return true;
 }
 function allowed(n){if(phase!=='active')return false;if(!validTime(n)||n<last){stop('Horloge monotone invalide');return false;}last=n;if(!safe()){stop('Conditions de sécurité perdues');return false;}return true;}
 function sync(){s={...s,t:last/1000,...b.view(last)};c.tick(s);player.poll();if(player.status().fault){stop('Défaut audio');return false;}return true;}
 function start({subscribe}={}){
  if(phase!=='idle'||!safe()||typeof subscribe!=='function')return false;
  const epoch=c.start();s={mode:'simulation',epoch,t:0,suspended:false,localAudioReady:true,voiceMode:'actif',functions:{hydration:true,navigation:false,cadenceCorrection:false,gearCorrection:false},navigationHold:false,gpsOK:false,rollingEvidence:null};
  try{player=makePlayer({library,port,visible:()=>phase==='active'&&safe(),getStatus:()=>c.status,getCandidate:()=>null,take:()=>c.take(s),finish:(m,outcome)=>{const a=c.finish(m,outcome,s);if(a)note('audio',{type:m.type,outcome,completed:a.completed});return a;}});}catch(e){c.stop(s);phase='fault';reason='Lecteur indisponible';return false;}
  phase='active';subscribing=true;
  try{const off=subscribe({position:(p,w,n)=>ingest(p,w,n),error:n=>gpsError(n)});if(typeof off!=='function')throw Error('Libération GPS manquante');releaseGps=off;if(phase!=='active')release();if(!safe())stop('Conditions de sécurité perdues');}catch{releaseFailed=true;if(phase==='active')stop('Abonnement GPS non confirmé');}finally{subscribing=false;settle();}
  return phase==='active';
 }
 function ingest(p,w,n){if(!allowed(n))return false;const ok=b.ingest(p,w,n);sync();return ok;}
 function gpsError(n){if(!allowed(n))return false;b.error(n);return sync();}
 function pause(n,on){if(!allowed(n)||typeof on!=='boolean')return false;b.transition(n,on);return sync();}
 function mode(n,value){if(!allowed(n)||!['actif','réduit','silencieux'].includes(value))return false;s={...s,voiceMode:value};return sync();}
 function tick(n){if(phase==='closing'){player?.poll();settle();return false;}if(!allowed(n)||!sync())return false;player.pump();if(player.status().fault)stop('Défaut audio');return phase==='active';}
 return {start,ingest,gpsError,pause,mode,tick,stop,status:()=>({phase,reason,rolling:c.status.rolling,audio:player?.status()??null,releaseFailed,events:events.slice()})};
}
