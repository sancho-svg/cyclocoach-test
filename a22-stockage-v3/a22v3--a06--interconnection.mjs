// PA05: isolated simulation. No browser APIs, real data, audio, network or storage.
import {createBleProvenance} from './a22v3--a06--modules--ble-provenance.mjs';
import {createGpsProvenance} from './a22v3--a06--modules--gps-provenance.mjs';
import {createVoiceCoordinator} from './a22v3--a06--modules--voice-coordinator.mjs';
import {assessNetwork} from './a22v3--a06--modules--network-policy.mjs';
const MODE='simulation';
const defaults=Object.freeze({scenarioOnline:false,browserOnline:null,serviceReachable:null,consent:false,localMap:false,storageOK:true,battery:null,safe:false,localAudioReady:false,interrupted:false});
const tri=v=>v===null||typeof v==='boolean';
function context(base,patch){
 if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(k=>!Object.hasOwn(defaults,k)))throw Error('Contexte fictif inconnu');
 const c={...base,...patch};
 for(const k of Object.keys(defaults))if(k==='battery'?!(c[k]===null||Number.isInteger(c[k])&&c[k]>=0&&c[k]<=100):['browserOnline','serviceReachable'].includes(k)?!tri(c[k]):typeof c[k]!=='boolean')throw Error('Contexte fictif invalide : '+k);
 return Object.freeze(c);
}
const deepFreeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.values(o).forEach(deepFreeze);Object.freeze(o);}return o;};
export function createInterconnection({mode,bleDeps,gpsDeps,voiceDeps,createMatcher,bridge,navigationPolicy}={}){
 if(mode!==MODE||typeof createMatcher!=='function')throw Error('Simulation et moteur de projection historique requis');
 const ble=createBleProvenance({...bleDeps,mode:MODE}),gps=createGpsProvenance({...gpsDeps,mode:MODE}),voice=createVoiceCoordinator({...voiceDeps,navigationPolicy:navigationPolicy?.policy??null,mode:MODE});
 let c=defaults, lifecycle='idle', reason=null, now=-1, origin=null, voiceEpoch=null, routeSerial=0, routeRevision=null, matcher=null, lastFix=null, match=null, snap=null;
 const checkTime=t=>{if(!Number.isFinite(t)||t<0||t<now)throw Error('Horloge monotone commune invalide');};
 const checkStarted=()=>{if(lifecycle==='idle')throw Error('Session non démarrée');};
 const requireActive=()=>{if(lifecycle!=='active')throw Error('Session inactive');};
 const fault=()=>c.interrupted?'interruption':!c.storageOK?'stockage indisponible':c.battery!==null&&c.battery<=5?'batterie critique':null;
 function resetMatch(){matcher?.reset();match=null;}
 function suspend(t,why){lifecycle='paused';reason=why;ble.suspend(t);gps.suspend(t);resetMatch();}
 function sync(t){
  now=t;
  if(lifecycle==='active'&&fault())suspend(t,fault());
  const b=ble.sample(t),g=gps.sample(t).gps,active=lifecycle==='active';
  // Match only distinct qualified GPS events, not repeated polling. No map => no route evidence.
  const key=g.position?JSON.stringify([g.generation,g.eventId,g.sourceAt]):null;
  if(!active||!key||!c.localMap||!matcher)resetMatch();
  else if(key!==lastFix){match=matcher.push({...g.position,timestamp:g.sourceAt},t);}
  else if(match)match=matcher.tick(t);
  lastFix=key;
  const routeCertain=active&&c.localMap&&!!g.position&&match?.status==='proche du tracé';
  const nav=active&&c.safe&&routeCertain;
  const low=c.battery!==null&&c.battery<=15;
  const network=assessNetwork({mode:MODE,scenarioOnline:c.scenarioOnline,browserOnline:c.browserOnline,serviceReachable:c.serviceReachable,consent:c.consent,engineAllows:active&&!low});
  const functions=Object.freeze({record:active&&c.storageOK,hydration:active,heartAnalysis:active&&b.sources.heart.value!==null,navigation:!!nav,localReroute:false,gradeTargets:false,cadenceCorrection:false,gearCorrection:false,onlineServices:network.conditionsWouldPermit,optionalDisplay:active&&!low});
  // No grade/effort qualification attached yet: never fabricate target or corrective command.
  let voiceInput={mode:MODE,epoch:voiceEpoch,t:(t-origin)/1000,suspended:!active,localAudioReady:c.localAudioReady,functions,gpsOK:active&&!!g.position,routeCertain:!!routeCertain,routeRevision,cadenceConfirmed:active&&b.sources.cadence.status==='confirmed',gearContextOK:false,motion:null,cadLinked:active&&b.sources.cadence.status==='confirmed',cadence:active?b.sources.cadence.value:null,target:null,direction:null,type:null,message:null};

  const data={cadence:active?b.sources.cadence.value:null,heart:active?b.sources.heart.value:null,position:active?g.position:null,speed:active?g.speed:null,grade:null};
  snap=deepFreeze({mode:MODE,activated:false,at:t,elapsedSeconds:voiceInput.t,lifecycle,reason,context:c,ble:b,gps:g,route:{revision:routeRevision,certain:!!routeCertain,match:match?{...match}:null,origin:'C74-projection-simulation',guidanceGenerated:false},data,functions,network,voice:voice.status,storageWritten:false,audioPlayed:false});
  if(navigationPolicy){
   const candidate=navigationPolicy.evaluate(snap);
   const reroute=navigationPolicy.status.reroute;
   if(reroute?.suspendOriginal){snap=deepFreeze({...snap,route:{...snap.route,certain:false},functions:{...snap.functions,navigation:!!candidate,localReroute:reroute.available}});voiceInput={...voiceInput,routeCertain:false,functions:snap.functions};}
   if(candidate&&reroute?.suspendOriginal){voiceInput={...voiceInput,routeCertain:true,functions:{...voiceInput.functions,navigation:true}};}
   voiceInput={...voiceInput,navigationCandidate:candidate,navigationHold:navigationPolicy.status.hold};
   snap=deepFreeze({...snap,route:{...snap.route,guidanceGenerated:!!candidate, guidanceOrigin:candidate?.origin??null},guidance:{...navigationPolicy.status, candidate}});
  }
  if(bridge)voiceInput=bridge.input(voiceInput,snap);
  voice.tick(voiceInput);
  if(voiceInput.navigationCandidate)voice.offer(voiceInput,voiceInput.navigationCandidate);
  snap=deepFreeze({...snap,functions:voiceInput.functions,voice:voice.status});
  return voiceInput;
 }
 function advance(t){checkStarted();checkTime(t);return sync(t);}
 function result(value){snap=deepFreeze({...snap,voice:voice.status});return value;}
 function start(t,patch={}){if(lifecycle!=='idle')throw Error('Une seule session par instance');checkTime(t);c=context(defaults,patch);origin=t;voiceEpoch=voice.start();ble.start(t);gps.start(t);lifecycle='active';sync(t);return snap;}
 function configure(t,patch){const next=context(c,patch);advance(t);if(lifecycle==='stopped')throw Error('Session terminée');c=next;sync(t);return snap;}
 function setRoute(t,parts){checkTime(t);requireActive();const next=createMatcher(parts);advance(t);requireActive();matcher=next;routeRevision='fixture-'+(++routeSerial);match=null;sync(t);return routeRevision;}
 function connectBle(t,kind){advance(t);requireActive();const token=ble.connect(kind,t);sync(t);return token;}
 function connectGps(t){advance(t);requireActive();const token=gps.connect(t);resetMatch();sync(t);return token;}
 function receiveBle(t,token,p){advance(t);const v=ble.receive(token,p,t);sync(t);return v;}
 function receiveGps(t,token,p){advance(t);const v=gps.receive(token,p,t);sync(t);return v;}
 function disconnectBle(t,token){advance(t);const v=ble.disconnect(token,t);sync(t);return v;}
 function disconnectGps(t,token){advance(t);const v=gps.disconnect(token,t);sync(t);return v;}
 function gpsFailure(t,token){advance(t);const v=gps.failure(token,t);sync(t);return v;}
 function offerNavigation(t,event){const s=advance(t);if(navigationPolicy)return false;const g=snap.gps;
  // Fixture commands only; geometry alone does not generate a turn or prove a reroute.
  if(event?.mode!==MODE||event.origin!=='fixture-navigation'||!['left','right'].includes(event.action)||event.routeRevision!==routeRevision||!g.position||event.generation!==g.generation||event.fixId!==g.eventId||!s.routeCertain)return false;
  return result(voice.offer(s,{type:'navigation',action:event.action,eventId:event.id,routeRevision}));
 }
 function offerCorrection(t,event){const s=advance(t);return result(voice.offer({...s,type:event.type,message:event.text},event));}
 function take(t){return result(voice.take(advance(t)));}
 function finish(t,message,outcome){return result(voice.finish(message,outcome,advance(t)));}
 function resume(t){advance(t);if(lifecycle!=='paused'||fault()||voice.status.active)throw Error('Reprise non autorisée : résoudre la cause et acquitter la voix');
  ble.start(t);gps.start(t);resetMatch();if(matcher)routeRevision='fixture-'+(++routeSerial);lifecycle='active';reason=null;sync(t);return snap;}
 function stop(t){advance(t);if(lifecycle==='stopped')return snap;ble.suspend(t);gps.suspend(t);resetMatch();lifecycle='stopped';reason='arrêt';const s=sync(t);voice.stop(s);result(null);return snap;}
 return Object.freeze({start,configure,setRoute,connectBle,connectGps,receiveBle,receiveGps,disconnectBle,disconnectGps,gpsFailure,offerNavigation,offerCorrection,take,finish,resume,stop,step:t=>{advance(t);return snap;},get snapshot(){return snap;}});
}
