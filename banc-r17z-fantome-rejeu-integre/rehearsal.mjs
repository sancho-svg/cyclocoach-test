// R17Z — exercise-free integrated rehearsal, with the original selected by R17Y.
// Initial integration uses only gap-free observed portions. No real GPS, voice, or route prescription.
import {previewRankedGhost} from '../banc-r17y-fantome-calendrier-integre/calendar.mjs';
import {reviewObservedRoute} from '../banc-r17v-fantome-bornes-observees/review.mjs';
import {createGhostView} from '../banc-r17h-fantome-affichage/view.mjs';
import {createGhostVoice} from '../banc-r17i-fantome-voix/voice.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)};
export async function prepareRehearsal({mode,calendar,cadence,active=()=>true}={}){
 ck(mode==='simulation'&&calendar?.mode==='simulation'&&active(),'simulation-required');
 // Copy original bytes before asynchronous review: no swap between selection and playback.
 const originals=calendar.originals.map(x=>({...x,raw:x.raw.slice(0),conditions:structuredClone(x.conditions??null)}));
 const preview=await previewRankedGhost({...calendar,originals,active});
 const deny=reason=>({schema:'R17Z-rehearsal-v1',status:'deferred',reason,session:null,simulation:true,activePrescription:false,referenceApproved:false});
 ck(active(),'interrupted');
 const appointment=preview.rows.find(r=>r.appointment?.kind==='ghost')?.appointment;
 if(!appointment)return deny(preview.summary.reason??'ghost-not-planned');
 ck(appointment.referenceScope==='observed-section-only'&&appointment.referenceApproved===false,'scope-divergent');
 const item=originals.find(x=>x.id===appointment.referenceId);
 ck(item,'selected-original-absent');checkEnvelope(item.raw);ck(await hash(item.raw)===item.id&&active(),'original-integrity-failure');
 const review=reviewObservedRoute(readFIT(item.raw),{active});
 if(review.status!=='observed-section-candidate')return deny(review.reason);
 if(review.trace.gaps.length)return deny('historical-gaps-not-supported');
 // Adapter preserves exactly the observed points and their relative timestamps.
 // The internal legacy schema is only used for the simulation API, not as full-session proof.
 const trace={schema:'R17A-ordered-trace-v1',activityId:item.id,clock:'elapsed',points:review.trace.points,gaps:[],lengthM:review.trace.lengthM,elapsedS:review.trace.elapsedS,timerStrict:false,timerS:null,pauseS:null};
 const view=createGhostView({mode,trace,cadence}),voice=createGhostVoice({mode});
 let state='idle',lastView=null,reason=null;
 const output=(v,announcement=null)=>({schema:'R17Z-rehearsal-frame-v1',view:v,announcement,state,reason,referenceScope:'observed-section-only',trafficNeutralizationProven:false,realAudioEnabled:false,activePrescription:false,simulation:true,fullSessionReplayProven:false});
 function halt(why){state='suspended';reason=why;voice.stop();lastView=view.interrupt();return output(lastView)}
 function start(fix,{explicit=false}={}){
  ck(state==='idle','already-started');if(!active()||!explicit)return halt('start-not-qualified');
  lastView=view.start(fix);if(lastView.status!=='start-qualified')return halt('start-not-qualified');
  state='tracking';return output(lastView);
 }
 function observe(fix,context={}){
  if(state!=='tracking')return output(lastView);
  if(!active())return halt('interrupted');
  if(context.trafficStop===true)return halt('traffic-stop-comparison-unqualified');
  if(context.unknownStop===true)return halt('stop-cause-unqualified');
  if(context.safeContext!==true||context.routeCertain!==true)return halt('context-unqualified');
  lastView=view.observe(fix);
  if(lastView.comparisonLabel==='Comparaison suspendue')return halt('position-or-clock-unqualified');
  const snapshot={mode,t:fix.elapsedS,view:lastView,voiceMode:context.voiceMode,localAudioReady:context.localAudioReady,higherPriorityBusy:context.higherPriorityBusy,safeContext:context.safeContext,guidanceCompliant:context.guidanceCompliant,routeCertain:context.routeCertain,moving:context.moving,ghostMode:true};
  const offered=voice.observe(snapshot),announcement=offered?voice.consume(offered,snapshot):null;
  return output(lastView,announcement);
 }
 return {schema:'R17Z-rehearsal-v1',status:'fixture-ready',reason:null,session:Object.freeze({start,observe,interrupt:()=>halt('explicit-interruption')}),scope:'observed-section-only',simulation:true,referenceApproved:false,activePrescription:false};
}
export function publicSummary(r){return {schema:r.schema,status:r.status,reason:r.reason,sessionAvailable:!!r.session,simulation:true,referenceApproved:false,activePrescription:false,privateValuesExported:false}}
