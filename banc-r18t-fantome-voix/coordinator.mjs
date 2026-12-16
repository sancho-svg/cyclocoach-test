import {RollingHydration,MAX_GAP} from '../banc-r6-hydratation/clock.mjs';
// R18T extension of R14Q — isolated simulation, no speech, network, GPS, BLE or persistence APIs.
// Time t = elapsed session seconds, monotonic. Historical eligibility is injected.
// Rendering contract only. No audio assets selected or played.
export const VOICE_PROFILE='A27-R1-V/texte-simulation';
const deliveryIdentity=new WeakMap();
export const matchesLegacyDelivery=(m,r)=>{const a=deliveryIdentity.get(m);return !!a&&a.type===r.type&&a.regKey===r.key&&a.regT===r.t&&a.text===r.text;};
const modes=new Set(['actif','réduit','silencieux']);
function render(m,s){
 if(m.type==='confirmation')return 'Fréquence de pédalage cible atteinte';
 if(m.type==='hydratation'||m.type==='navigation'||m.type==='alerte'||m.type==='guidage'||m.type==='fantome')return m.text;
 // A02 bridge supplies semantic side; do not infer it from the spoken text.
 let side=m.direction;
 if(!['basse','haute'].includes(side)&&Array.isArray(s.target)&&Number.isFinite(s.cadence))side=s.cadence<s.target[0]?'basse':s.cadence>s.target[1]?'haute':null;
 if(!['basse','haute'].includes(side))return null;
 return m.type==='cadence'?(side==='basse'?'Augmente ta fréquence de pédalage':'Diminue ta fréquence de pédalage'):(side==='basse'?'Rajoute une dent':'Enlève une dent');
}
const alertTexts=Object.freeze({'storage-unavailable':'Attention, stockage indisponible.','battery-critical':'Attention, batterie critique.',interruption:'Attention, séance interrompue.'});
const rank=Object.freeze({alerte:-1,navigation:0,hydratation:1,guidage:2,cadence:3,braquet:4,confirmation:5,fantome:6});
const corrective=new Set(['cadence','braquet','confirmation']);
const navTexts=Object.freeze({left:'Tourner à gauche.',right:'Tourner à droite.',offRoute:'Hors parcours.',rerouted:'Raccordement calculé.',recovered:'Parcours retrouvé.'});
const finite=Number.isFinite;
export function createVoiceCoordinator({mode,eligible,targetKey,correction,regulationPolicy=null,navigationPolicy=null,guidancePolicy=null,ghostPolicy=null,importantAlerts=false,alertRecoverySeconds=0}={}){
 if(mode!=='simulation'||![eligible,targetKey,correction].every(x=>typeof x==='function'))throw Error('Simulation et fonctions historiques requises');
 let lastGear=-Infinity, previousMode=null, modeChangedAt=-Infinity;
 if(!Number.isFinite(alertRecoverySeconds)||alertRecoverySeconds<0)throw Error("Durée de réarmement invalide");
 let ghostSeen=new Set(),lastGhostInfo=-Infinity,guideSeen=new Set(),seenAlerts=new Set(), recoveredAt=new Map();
 const codes=s=>importantAlerts===true&&Array.isArray(s.importantAlertCodes)?Object.keys(alertTexts).filter(k=>s.importantAlertCodes.includes(k)):[];
 let t=-1,epoch=0,running=false,queue=[],active=null,lastCad=-Infinity,serial=0,navSeen=new Set(),lastEpisode={braquet:0,confirmation:0};
 let rolling=new RollingHydration(), lastEvidence=null, mutedThrough=0, retryAt=0;
 const nowMs=s=>Math.round(s.t*1000);
 const fresh=s=>rolling.last?.kind==='moving'&&nowMs(s)>=rolling.last.t&&nowMs(s)-rolling.last.t<=MAX_GAP;
 const suppressed=s=>!['actif','réduit'].includes(s.voiceMode??'actif')||s.functions?.hydration!==true;
 function observeRolling(s){
  const e=s.rollingEvidence,n=nowMs(s);
  const structural=e&&Number.isSafeInteger(e.timeMs)&&e.timeMs>=0&&e.timeMs<=n&&['moving','still','unknown','paused'].includes(e.kind);
  const newer=structural&&(!lastEvidence||e.timeMs>lastEvidence.timeMs);
  const eligible=structural&&n-e.timeMs<=MAX_GAP&&s.suspended===false&&s.gpsOK===true;
  if(!eligible||lastEvidence&&e.timeMs<lastEvidence.timeMs){rolling.gap();}
  else if(newer){rolling.observe(e.timeMs,e.kind);}
  else if(lastEvidence.kind!==e.kind){rolling.gap();lastEvidence={timeMs:e.timeMs,kind:'conflict'};}
  // Consume the timestamp even while paused: it cannot be replayed as evidence on resume.
  if(newer)lastEvidence={timeMs:e.timeMs,kind:e.kind};
  if(suppressed(s))mutedThrough=Math.max(mutedThrough,rolling.slot);
 }
 const clock=s=>{if(s?.mode!=='simulation'||!finite(s.t)||s.t<0||s.t<t||s.epoch!==epoch)throw Error('Instantané fictif ou horloge invalide');t=s.t;};
 const permitted=(type,s)=>{if(!running||s.localAudioReady!==true)return false;if(type==='alerte')return importantAlerts===true&&['actif','réduit'].includes(s.voiceMode??'actif');if(s.suspended!==false)return false;const voiceMode=s.voiceMode??'actif';if(!modes.has(voiceMode)||voiceMode==='silencieux'||(voiceMode==='réduit'&&!['navigation','hydratation'].includes(type)))return false;const p=s.functions??{};if(type==='fantome')return voiceMode==='actif'&&p.ghostVoice===true&&s.ghostMode===true&&s.ghostActive===true&&s.gpsOK===true&&s.routeCertain===true&&s.ghostSafetyClear===true&&!s.navigationHold&&typeof ghostPolicy==='function';if(type==='hydratation')return p.hydration===true;if(type==='guidage')return p.guidedWorkout===true&&s.guidedMode===true&&s.guidedActive===true&&!s.navigationHold&&typeof guidancePolicy==='function';if(type==='navigation')return p.navigation===true&&s.gpsOK===true&&s.routeCertain===true;if(corrective.has(type))return s.guidedMode!==true&&!s.navigationHold&&p.cadenceCorrection===true&&s.cadenceConfirmed===true&&s.gpsOK===true&&(type!=='braquet'||p.gearCorrection===true&&s.gearContextOK===true);return false;};
 const valid=(m,s,playing=false)=>{if(!permitted(m.type,s)||s.t<m.t)return false;
  if(m.type==='alerte')return codes(s).includes(m.alertCode)&&(playing||s.t-m.t<=30);
  if(m.type==='hydratation')return fresh(s)&&!s.navigationHold&&m.slot>mutedThrough&&(playing||rolling.pending===m.slot&&s.t>=retryAt);
  if(m.type==='guidage')return guidancePolicy(m,s,playing)===true;
  if(m.type==='fantome')return ghostPolicy(m,s,playing)===true;
  if(m.type==='navigation')return s.routeRevision===m.routeRevision&&(navigationPolicy?navigationPolicy(m,s,playing):(playing||s.t-m.t<=10));
  if(regulationPolicy)return regulationPolicy(m,s,playing);
  if(!playing)return eligible(m,s);
  // Gear/recovery IDs may be cleared on delivery; keep checking actual relevance, not consumed queue IDs.
  if(s.motion!=='Pédalage'||!s.cadLinked||!finite(s.cadence)||s.cadence<=0||targetKey(s.target)!==m.targetKey)return false;
  if(m.type==='confirmation')return correction(s.target,s.cadence)===null;
  if(m.type==='cadence')return correction(s.target,s.cadence)===m.text&&s.direction===m.text;
  return correction(s.target,s.cadence)===m.direction;
 };
 function refresh(s){clock(s);if(running)observeRolling(s);const v=s.voiceMode??'actif';if(previousMode!==null&&v!==previousMode){modeChangedAt=s.t;queue=queue.filter(m=>!corrective.has(m.type)&&m.type!=='fantome');if(active&&(corrective.has(active.message.type)||active.message.type==='fantome'))active.cancelRequested=true;}previousMode=v;queue=queue.filter(m=>valid(m,s));if(active&&!active.cancelRequested&&!valid(active.identity,s,true))active.cancelRequested=true;}
 function start(){if(running||active)throw Error('Session déjà active ou annulation non acquittée');epoch++;t=-1;running=true;previousMode=null;modeChangedAt=-Infinity;queue=[];lastCad=-Infinity;lastGear=-Infinity;rolling=new RollingHydration();lastEvidence=null;mutedThrough=0;retryAt=0;navSeen=new Set();guideSeen=new Set();ghostSeen=new Set();lastGhostInfo=-Infinity;seenAlerts=new Set();recoveredAt=new Map();lastEpisode={braquet:0,confirmation:0};return epoch;}
 function ghostYields(){if(queue.some(m=>m.type!=='fantome')){queue=queue.filter(m=>m.type!=='fantome');if(active?.message.type==='fantome')active.cancelRequested=true;}}
 function tick(s){refresh(s);if(!running)return;
  // Experimental, explicitly enabled: three fixed technical alerts, one per episode.
  const present=codes(s);
  for(const code of Object.keys(alertTexts)){
   if(!present.includes(code)){if(seenAlerts.has(code)&&!recoveredAt.has(code))recoveredAt.set(code,s.t);continue;}
   const rearmed=!seenAlerts.has(code)||(recoveredAt.has(code)&&s.t-recoveredAt.get(code)>=alertRecoverySeconds);
   if(rearmed&&permitted('alerte',s))queue.push({type:'alerte',alertCode:code,text:alertTexts[code],t:s.t});
   // A suppressed relapse is itself a continuing episode; no delayed catch-up.
   seenAlerts.add(code);recoveredAt.delete(code);
  }
  if(queue.some(m=>m.type==='alerte')&&active&&active.message.type!=='alerte')active.cancelRequested=true;
  // Sole hydration source: qualified rolling time; the elapsed clock never generates a reminder.
  if(rolling.pending!==null&&rolling.pending>mutedThrough&&s.t>=retryAt&&fresh(s)&&!s.navigationHold&&permitted('hydratation',s)&&active?.message.type!=='hydratation'&&!queue.some(m=>m.type==='hydratation'))queue.push({type:'hydratation',text:'Hydratation',t:s.t,slot:rolling.pending});
  ghostYields();
 }
 function offer(s,c){tick(s);
  // Ghost events are consumed even when suppressed; never replay a skipped event later.
  if(c?.type==='fantome'){
   if(c!==s.ghostCandidate||typeof c.eventId!=='string'||!c.eventId||c.eventId.length>128||ghostSeen.has(c.eventId)||ghostSeen.size>=1000)return false;
   ghostSeen.add(c.eventId);
   if(!permitted(c.type,s)||!Number.isSafeInteger(c.at)||c.at<=modeChangedAt*1000||queue.length||active)return false;
   const m={...c,t:s.t};
   if(!valid(m,s)||c.kind==='info'&&s.t-lastGhostInfo<180)return false;
   if(c.kind==='info')lastGhostInfo=s.t;
   queue.push(m);return true;
  }
  if(!c||!Object.hasOwn(rank,c.type)||(c.type==='hydratation'||c.type==='alerte')||!permitted(c.type,s))return false;
  let m;if(c.type==='guidage'){
   if(c!==s.guidedCandidate||typeof c.eventId!=='string'||c.eventId.length>128||guideSeen.has(c.eventId)||guideSeen.size>=1000||queue.some(x=>x.type==='guidage')||active?.message.type==='guidage')return false;
   m={...c,t:s.t};if(!valid(m,s))return false;
  }else if(c.type==='navigation'){
   if((navigationPolicy?(!s.navigationCandidate||c!==s.navigationCandidate):!Object.hasOwn(navTexts,c.action))||typeof c.eventId!=='string'||!c.eventId||c.eventId.length>128||typeof s.routeRevision!=='string'||!s.routeRevision||c.routeRevision!==s.routeRevision)return false;
   const id=JSON.stringify([c.routeRevision,c.eventId]);if(navSeen.has(id)||queue.filter(x=>x.type==='navigation').length>=5)return false;
   if(navSeen.size>=10000)return false; // bounded; revisit in final navigation adapter
   m={type:'navigation',text:navigationPolicy?c.text:navTexts[c.action],t:s.t,routeRevision:c.routeRevision,eventId:c.eventId,distanceM:c.distanceM??null};navSeen.add(id);
   if(active&&(active.message.type==='hydratation'||active.message.type==='guidage'||navigationPolicy&&c.stage==='imminente'&&corrective.has(active.message.type)))active.cancelRequested=true;
  }else{
   if((Number.isFinite(c.regT)&&c.regT<=modeChangedAt)||typeof c.text!=='string'||c.text!==s.message||s.type!==c.type||!targetKey(s.target))return false;
   m={type:c.type,text:c.text,t:s.t,targetKey:targetKey(s.target),gearId:s.gearId??null,recoveryId:s.recoveryId??null,direction:s.direction??null,regKey:c.regKey??null,regEpoch:c.regEpoch??null,regEpisode:c.regEpisode??null,regT:c.regT??null};
   if(c.type==='braquet'&&(!Number.isSafeInteger(m.gearId)||m.gearId<=lastEpisode.braquet)||c.type==='confirmation'&&(!Number.isSafeInteger(m.recoveryId)||m.recoveryId<=lastEpisode.confirmation))return false;
   if(!(regulationPolicy?regulationPolicy(m,s,false):eligible(m,s))||queue.some(x=>x.type===m.type)||active?.message.type===m.type)return false;
   if(c.type==='cadence'&&s.t-lastCad<60||c.type==='braquet'&&s.t-lastGear<120)return false;
  }
  queue.push(m);ghostYields();return true;
 }
 function take(s){tick(s);if(!running||active)return null;queue.sort((a,b)=>rank[a.type]-rank[b.type]||a.t-b.t);while(queue.length){if(s.navigationHold&&!['navigation','alerte'].includes(queue[0].type))return null;const m=queue.shift();if(m.type==='cadence'&&s.t-lastCad<60||m.type==='braquet'&&s.t-lastGear<120)continue;if(!valid(m,s))continue;const text=render(m,s);if(text===null)continue;if(m.type==='hydratation'){const reservation=rolling.request({nowMs:nowMs(s),navigationBusy:false,audioBusy:false});if(!reservation)continue;m.rollingId=reservation.id;m.slot=reservation.slot;}if(m.type==='guidage'){if(guideSeen.has(m.eventId))continue;guideSeen.add(m.eventId);}const identity=Object.freeze({...m});const message=Object.freeze({...m,text,mode:'simulation',activated:false,voiceProfile:VOICE_PROFILE,epoch,id:++serial});deliveryIdentity.set(message,identity);active={message,identity,cancelRequested:false};if(m.type==='cadence')lastCad=s.t;if(m.type==='braquet'){lastEpisode.braquet=m.gearId;lastGear=s.t;}if(m.type==='confirmation')lastEpisode.confirmation=m.recoveryId;return message;}return null;}
 function finish(message,outcome,s){refresh(s);if(!active||active.message!==message||!['ended','cancelled','error'].includes(outcome))return null;
  const completed=outcome==='ended'&&!active.cancelRequested;if(message.type==='hydratation'){rolling.finish(message.rollingId,completed);if(!completed)retryAt=s.t+5;}active=null;return Object.freeze({message,outcome,completed,mode:'simulation',activated:false});}
 function stop(s){refresh(s);running=false;rolling.end();queue=[];if(active)active.cancelRequested=true;}
 return Object.freeze({start,tick,offer,take,finish,stop,get status(){return Object.freeze({mode:'simulation',activated:false,epoch,running,pending:queue.length,rolling:Object.freeze({...rolling.snapshot(),mutedThrough}),active:active?.message??null,cancelRequested:active?.cancelRequested??false});}});
}
