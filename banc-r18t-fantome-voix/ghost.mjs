// Fixed texts for future Antoine extension. No new audio file or fallback TTS.
import {expected} from '../a27-r1-antoine-p2/catalogue.mjs';
export const catalogue=Object.freeze([
 {id:'fantome-avance',kind:'info',text:"Tu es en avance sur ton fantôme."},
 {id:'fantome-retard',kind:'info',text:"Ton fantôme est devant. Maintiens les consignes du coach."},
 {id:'fantome-pause-approche',kind:'pause',text:"Pause prévue à proximité. Arrête-toi uniquement en lieu sûr."},
 {id:'fantome-pause-debut',kind:'pause',text:"Pause commencée."},
 {id:'fantome-pause-fin',kind:'pause',text:"Pause terminée. Reprends lorsque les conditions le permettent."}
].map(Object.freeze));
const byId=new Map(catalogue.map(x=>[x.id,x]));
const key=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,48}$/.test(x);
export const policy=Object.freeze({minDeltaS:30,minInfoIntervalS:180,maxStartAgeMs:4000,maxPlayingAgeMs:12000});
function candidate(id,{sessionKey,eventKey,routeRevision,now}){
 if(!byId.has(id)||!key(sessionKey)||!key(eventKey)||!key(routeRevision)||!Number.isSafeInteger(now)||now<0)return null;
 const x=byId.get(id);
 return Object.freeze({type:'fantome',kind:x.kind,clipId:id,text:x.text,eventId:sessionKey+'-'+eventKey+'-'+id,routeRevision,at:now,simulationOnly:true});
}
export function fromProgress(r,{sessionKey,eventKey,routeRevision,now,optionalInfoEnabled=false}={}){
 if(optionalInfoEnabled!==true||r?.simulationOnly!==true||r.activePrescription!==false||r.referenceApproved!==false||r.officialResult!==false||r.status!=='tracking'||r.display?.provisional!==false||!Number.isFinite(r.display.advanceS)||Math.abs(r.display.advanceS)<policy.minDeltaS)return null;
 return candidate(r.display.advanceS>0?'fantome-avance':'fantome-retard',{sessionKey,eventKey,routeRevision,now});
}
export function fromPause(r,{sessionKey,eventKey,routeRevision,now}={}){
 if(r?.simulationOnly!==true||r.activePrescription!==false||r.automaticStopAuthorized!==false)return null;
 const id=r.state==='await-stop'&&r.announcement==='approach-pause'?'fantome-pause-approche':
 r.state==='countdown'&&r.announcement==='pause-countdown-start'&&r.remainingMs>60000?'fantome-pause-debut':
 r.state==='wait-safe-resume'&&r.announcement==='pause-complete-when-safe'&&r.remainingMs===0?'fantome-pause-fin':null;
 return candidate(id,{sessionKey,eventKey,routeRevision,now});
}
export function ghostPolicy(m,s,playing=false){
 const c=s.ghostCandidate,x=byId.get(m.clipId),now=Math.round(s.t*1000);
 return Boolean(x&&c?.type==='fantome'&&c.simulationOnly===true&&m.type==='fantome'&&m.clipId===c.clipId&&m.kind===x.kind&&m.text===x.text&&m.eventId===c.eventId&&m.routeRevision===s.routeRevision&&c.routeRevision===s.routeRevision&&m.at===c.at&&Number.isSafeInteger(c.at)&&now>=c.at&&(now-c.at)<(playing?policy.maxPlayingAgeMs:policy.maxStartAgeMs)&&s.ghostSafetyClear===true&&s.gpsOK===true&&s.routeCertain===true&&s.ghostActive===true&&s.ghostMode===true&&!s.navigationHold&&(m.kind!=='info'||s.functions?.ghostInfo===true));
}
export function audioEligibility(c){
 const x=byId.get(c?.clipId);const exact=!!x&&x.text===c.text&&c.type==='fantome'&&c.simulationOnly===true;
 return {catalogueMatch:exact,approvedExactClip:exact&&expected.some(e=>e.id===x.id&&e.text===x.text),realAudioEnabled:false,requiresAntoineExtension:exact,alternativeVoiceAllowed:false};
}
