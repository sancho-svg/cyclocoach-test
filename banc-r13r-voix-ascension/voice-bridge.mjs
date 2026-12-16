// R13R: simulation-only adapter for the existing R6B coordinator, not an audio player.
import {expected} from '../a27-r1-antoine-p2/catalogue.mjs';
export const ASCENT_TEXT='Montée à venir.';
export const ASCENT_CLIP_ID='ascent-approach';
export const catalogueHasAscent=()=>expected.some(x=>x.id===ASCENT_CLIP_ID&&x.text===ASCENT_TEXT);
const finite=Number.isFinite,token=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(x);
function validApproach(s,id,playing=false){
 const a=s?.ascentApproach;
 return s?.mode==='simulation'&&s.suspended===false&&s.gpsOK===true&&s.routeCertain===true&&s.turnPending===false&&!s.navigationHold&&s.functions?.navigation===true&&s.voiceMode!=='silencieux'&&a?.climbId===id&&a.routeRevision===s.routeRevision&&a.forward===true&&a.reliable===true&&finite(s.t)&&finite(a.t)&&s.t>=a.t&&s.t-a.t<4&&finite(a.distanceM)&&a.distanceM<=(50)&&a.distanceM>=(playing?0.001:20);
}
export function candidateFor(s,event){
 if(event?.type!=='ascent-approach'||!token(event.climbId)||!token(s?.routeRevision)||!validApproach(s,event.climbId)||!finite(event.distanceM)||Math.abs(event.distanceM-s.ascentApproach.distanceM)>.01)return null;
 return Object.freeze({type:'navigation',origin:'R13R-ascent-simulation',stage:'approche',text:ASCENT_TEXT,eventId:'ascent-'+event.climbId,routeRevision:s.routeRevision,distanceM:event.distanceM});
}
export function ascentPolicy(m,s,playing=false){
 if(m?.type!=='navigation'||m.text!==ASCENT_TEXT||!token(m.routeRevision)||m.routeRevision!==s?.routeRevision||!finite(m.t)||s.t<m.t||!playing&&s.t-m.t>=4||!finite(m.distanceM)||m.distanceM<20||m.distanceM>50||typeof m.eventId!=='string'||!m.eventId.startsWith('ascent-'))return false;
 const id=m.eventId.slice(7);
 return token(id)&&validApproach(s,id,playing);
}
// Do not expose a candidate to a real player; the approved catalogue has no such clip.
export function audioEligibility(){return {approvedCatalogueContainsClip:catalogueHasAscent(),realPlaybackEnabled:false,requiredClip:ASCENT_CLIP_ID,proposedText:ASCENT_TEXT}}
