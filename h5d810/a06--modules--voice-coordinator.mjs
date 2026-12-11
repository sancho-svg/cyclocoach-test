// PA04 — isolated simulation, no speech, network, GPS, BLE or persistence APIs.
// Time t = elapsed session seconds, monotonic. Historical eligibility is injected.
export const VOICE_PROFILE='SIM2.3D4/eSpeak-fr-local';
const rank=Object.freeze({navigation:0,hydratation:1,cadence:2,braquet:3,confirmation:4});
const corrective=new Set(['cadence','braquet','confirmation']);
const navTexts=Object.freeze({left:'Tourner à gauche.',right:'Tourner à droite.',offRoute:'Hors parcours.',rerouted:'Raccordement calculé.',recovered:'Parcours retrouvé.'});
const finite=Number.isFinite;
export function createVoiceCoordinator({mode,eligible,targetKey,correction,regulationPolicy=null,navigationPolicy=null}={}){
 if(mode!=='simulation'||![eligible,targetKey,correction].every(x=>typeof x==='function'))throw Error('Simulation et fonctions historiques requises');
 let lastGear=-Infinity;
 let t=-1,epoch=0,running=false,queue=[],active=null,lastCad=-Infinity,drinkSlot=0,serial=0,navSeen=new Set(),lastEpisode={braquet:0,confirmation:0};
 const clock=s=>{if(s?.mode!=='simulation'||!finite(s.t)||s.t<0||s.t<t||s.epoch!==epoch)throw Error('Instantané fictif ou horloge invalide');t=s.t;};
 const permitted=(type,s)=>{if(!running||s.suspended!==false||s.localAudioReady!==true)return false;const p=s.functions??{};if(type==='hydratation')return p.hydration===true;if(type==='navigation')return p.navigation===true&&s.gpsOK===true&&s.routeCertain===true;if(corrective.has(type))return !s.navigationHold&&p.cadenceCorrection===true&&s.cadenceConfirmed===true&&s.gpsOK===true&&(type!=='braquet'||p.gearCorrection===true&&s.gearContextOK===true);return false;};
 const valid=(m,s,playing=false)=>{if(!permitted(m.type,s)||s.t<m.t)return false;
  if(m.type==='hydratation')return playing||s.t-m.t<=120;
  if(m.type==='navigation')return s.routeRevision===m.routeRevision&&(navigationPolicy?navigationPolicy(m,s,playing):(playing||s.t-m.t<=10));
  if(regulationPolicy)return regulationPolicy(m,s,playing);
  if(!playing)return eligible(m,s);
  // Gear/recovery IDs may be cleared on delivery; keep checking actual relevance, not consumed queue IDs.
  if(s.motion!=='Pédalage'||!s.cadLinked||!finite(s.cadence)||s.cadence<=0||targetKey(s.target)!==m.targetKey)return false;
  if(m.type==='confirmation')return correction(s.target,s.cadence)===null;
  if(m.type==='cadence')return correction(s.target,s.cadence)===m.text&&s.direction===m.text;
  return correction(s.target,s.cadence)===m.direction;
 };
 function refresh(s){clock(s);queue=queue.filter(m=>valid(m,s));if(active&&!active.cancelRequested&&!valid(active.message,s,true))active.cancelRequested=true;}
 function start(){if(running||active)throw Error('Session déjà active ou annulation non acquittée');epoch++;t=-1;running=true;queue=[];lastCad=-Infinity;lastGear=-Infinity;drinkSlot=0;navSeen=new Set();lastEpisode={braquet:0,confirmation:0};return epoch;}
 function tick(s){refresh(s);if(!running)return;
  // At most one reminder per elapsed 10-minute slot, no historical catch-up.
  const slot=Math.floor(s.t/600);if(slot>drinkSlot){drinkSlot=slot;queue=queue.filter(m=>m.type!=='hydratation');if(permitted('hydratation',s)&&s.t-slot*600<=120&&active?.message.type!=='hydratation')queue.push({type:'hydratation',text:'Hydratation',t:slot*600,slot});}
 }
 function offer(s,c){tick(s);if(!c||!Object.hasOwn(rank,c.type)||c.type==='hydratation'||!permitted(c.type,s))return false;
  let m;if(c.type==='navigation'){
   if((navigationPolicy?(!s.navigationCandidate||c!==s.navigationCandidate):!Object.hasOwn(navTexts,c.action))||typeof c.eventId!=='string'||!c.eventId||c.eventId.length>128||typeof s.routeRevision!=='string'||!s.routeRevision||c.routeRevision!==s.routeRevision)return false;
   const id=JSON.stringify([c.routeRevision,c.eventId]);if(navSeen.has(id)||queue.filter(x=>x.type==='navigation').length>=5)return false;
   if(navSeen.size>=10000)return false; // bounded; revisit in final navigation adapter
   m={type:'navigation',text:navigationPolicy?c.text:navTexts[c.action],t:s.t,routeRevision:c.routeRevision,eventId:c.eventId,distanceM:c.distanceM??null};navSeen.add(id);
   if(navigationPolicy&&c.stage==='imminente'&&active&&corrective.has(active.message.type))active.cancelRequested=true;
  }else{
   if(typeof c.text!=='string'||c.text!==s.message||s.type!==c.type||!targetKey(s.target))return false;
   m={type:c.type,text:c.text,t:s.t,targetKey:targetKey(s.target),gearId:s.gearId??null,recoveryId:s.recoveryId??null,direction:s.direction??null,regKey:c.regKey??null,regEpoch:c.regEpoch??null,regEpisode:c.regEpisode??null,regT:c.regT??null};
   if(c.type==='braquet'&&(!Number.isSafeInteger(m.gearId)||m.gearId<=lastEpisode.braquet)||c.type==='confirmation'&&(!Number.isSafeInteger(m.recoveryId)||m.recoveryId<=lastEpisode.confirmation))return false;
   if(!(regulationPolicy?regulationPolicy(m,s,false):eligible(m,s))||queue.some(x=>x.type===m.type)||active?.message.type===m.type)return false;
   if(c.type==='cadence'&&s.t-lastCad<60||c.type==='braquet'&&s.t-lastGear<120)return false;
  }
  queue.push(m);return true;
 }
 function take(s){tick(s);if(!running||active)return null;queue.sort((a,b)=>rank[a.type]-rank[b.type]||a.t-b.t);while(queue.length){if(s.navigationHold&&queue[0].type!=='navigation')return null;const m=queue.shift();if(m.type==='cadence'&&s.t-lastCad<60||m.type==='braquet'&&s.t-lastGear<120)continue;if(!valid(m,s))continue;const message=Object.freeze({...m,mode:'simulation',activated:false,voiceProfile:VOICE_PROFILE,epoch,id:++serial});active={message,cancelRequested:false};if(m.type==='cadence')lastCad=s.t;if(m.type==='braquet'){lastEpisode.braquet=m.gearId;lastGear=s.t;}if(m.type==='confirmation')lastEpisode.confirmation=m.recoveryId;return message;}return null;}
 function finish(message,outcome,s){refresh(s);if(!active||active.message!==message||!['ended','cancelled','error'].includes(outcome))return null;
  const completed=outcome==='ended'&&!active.cancelRequested;active=null;return Object.freeze({message,outcome,completed,mode:'simulation',activated:false});}
 function stop(s){refresh(s);running=false;queue=[];if(active)active.cancelRequested=true;}
 return Object.freeze({start,tick,offer,take,finish,stop,get status(){return Object.freeze({mode:'simulation',activated:false,epoch,running,pending:queue.length,active:active?.message??null,cancelRequested:active?.cancelRequested??false});}});
}
