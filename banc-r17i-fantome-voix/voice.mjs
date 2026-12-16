// R17I — isolated text-candidate policy. No actual speech or audio authorization.
// Optional ghost reports are below all ordinary navigation, safety and coaching messages.
const ck=(v,m)=>{if(!v)throw Error(m)};
const phrases=Object.freeze({
 ahead:'Tu es en avance sur ton fantôme. Maintiens les consignes du coach.',
 behind:'Ton fantôme est devant toi. Maintiens les consignes du coach.',
 suspended:'Comparaison avec le fantôme suspendue.'
});
export const policy=Object.freeze({minimumIntervalS:300,stableDirectionS:15,maxObservationGapS:5,minDifferenceS:15});
export function createGhostVoice({mode}={}){
 ck(mode==='simulation','simulation-required');
 let lastT=-1,lastAnnouncement=-Infinity,direction=null,since=null,pending=null,serial=0,ended=false,episodeSuspended=false;
 const permitted=s=>s.voiceMode==='actif'&&s.localAudioReady===true&&s.higherPriorityBusy===false&&s.safeContext===true&&s.guidanceCompliant===true&&s.routeCertain===true&&s.moving===true&&s.ghostMode===true;
 function observe(s){
  ck(s?.mode==='simulation'&&Number.isFinite(s.t)&&s.t>=0&&s.t>=lastT&&s.view?.schema==='R17H-ghost-view-v1'&&s.view.simulation===true&&s.view.activePrescription===false,'invalid-snapshot');
  pending=null;if(ended)return null;
  const dt=s.t-lastT;lastT=s.t;
  if(dt>policy.maxObservationGapS){direction=null;since=null}
  const d=s.view.delta,qualified=s.view.status==='matched-fixture'&&['ahead','behind'].includes(d?.direction)&&Number.isSafeInteger(d.seconds)&&d.seconds>=policy.minDifferenceS;
  if(s.view.comparisonLabel==='Comparaison suspendue'){
   direction=null;since=null;
   // Suspension is shown visually. Do not speak over navigation or an unsafe context.
   if(!episodeSuspended&&permitted(s)&&s.t-lastAnnouncement>=policy.minimumIntervalS){
    episodeSuspended=true;pending=Object.freeze({id:++serial,t:s.t,kind:'suspended',text:phrases.suspended,simulation:true,realAudioEnabled:false});return pending;
   }
   episodeSuspended=true;return null;
  }
  if(!qualified||!permitted(s)){direction=null;since=null;return null}
  if(direction!==d.direction){direction=d.direction;since=s.t;return null}
  if(s.t-since<policy.stableDirectionS||s.t-lastAnnouncement<policy.minimumIntervalS)return null;
  pending=Object.freeze({id:++serial,t:s.t,kind:direction,text:phrases[direction],simulation:true,realAudioEnabled:false});return pending;
 }
 function consume(candidate,s){
  if(ended||candidate!==pending||!pending)return null;
  const offered=pending;pending=null;
  if(s?.mode!=='simulation'||s.t!==offered.t||!permitted(s)||s.view?.schema!=='R17H-ghost-view-v1'||s.view.simulation!==true||s.view.activePrescription!==false)return null;
  const d=s.view.delta;
  if(offered.kind==='suspended'?s.view.comparisonLabel!=='Comparaison suspendue':s.view.status!=='matched-fixture'||d?.direction!==offered.kind||!Number.isSafeInteger(d.seconds)||d.seconds<policy.minDifferenceS)return null;
  lastAnnouncement=s.t;return candidate;
 }
 function stop(){ended=true;pending=null}
 return Object.freeze({observe,consume,stop});
}
export function audioEligibility(c){return {candidateAvailable:!!c,voice:'Antoine',approvedExactClip:false,realAudioEnabled:false,simulation:true}}
