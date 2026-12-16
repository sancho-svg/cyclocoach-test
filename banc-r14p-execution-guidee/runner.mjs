// R14P — guided workout execution clock; no BLE, GPS, speech or live activation.
// The experimental limits are software guardrails, not a medical model.
import {buildGuidedProtocol} from '../banc-r14o-protocoles-guides/protocol.mjs';
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b,finite=Number.isFinite,ck=(x,m)=>{if(!x)throw Error(m)};
export function createGuidedRunner(input,{maxRecoveryExtensionS=120}={}){
 const p=buildGuidedProtocol(input);
 ck(int(maxRecoveryExtensionS,0,600),'invalid-extension-limit');
 const totals={qualifiedMs:0,heldMs:0,extensionMs:0,transitions:0,skippedPhases:0,gaps:0,invalidMeasures:0};
 let index=0,phaseMs=0,last=null,lastQualified=false,state='idle',reason=null,epoch=0,extension=0;
 const completed=[],phase=()=>p.phases[index]??null;
 const view=()=>({state,reason,epoch,phase:state==='active'||state==='held'||state==='paused'?{...phase(),range:[...phase().range],remainingS:Math.max(0,Math.ceil((phase().seconds*1000-phaseMs)/1000)),extendingRecovery:extension>0}:null,elapsedS:totals.qualifiedMs/1000,navigationIndependent:true,simulation:true,actualAudioEnabled:false,activePrescription:false});
 function terminate(why){state='interrupted';reason=why;lastQualified=false;epoch++;return view()}
 function start(now){ck(state==='idle'&&int(now,0,Number.MAX_SAFE_INTEGER),'invalid-start');last=now;state='held';reason='awaiting-qualified-input';epoch++;return view()}
 function moveTo(i,why){
  completed.push({role:phase().role,qualifiedMs:phaseMs,extensionMs:extension,outcome:why});
  totals.skippedPhases+=Math.max(0,i-index-1);index=i;phaseMs=0;extension=0;epoch++;totals.transitions++;
  if(!phase()){state='completed';reason='protocol-finished';lastQualified=false}
 }
 function measures(x,now){
  const valid=(m,a,b)=>m?.qualified===true&&int(m.at,0,now)&&now-m.at<4000&&finite(m.value)&&m.value>=a&&m.value<=b;
  return {heart:valid(x?.heart,35,220)?x.heart.value:null,cadence:valid(x?.cadence,15,220)?x.cadence.value:null};
 }
 function step(now,x={}){
  ck(['active','held','paused'].includes(state)&&int(now,0,Number.MAX_SAFE_INTEGER)&&now>last,'invalid-step');
  const dt=now-last;last=now;
  if(x.healthWarning===true)return terminate('health-warning');
  const m=measures(x,now);
  if(m.heart!==null&&m.heart>phase().heartCeiling)return terminate('heart-ceiling-exceeded');
  if(x.sessionId!==p.sessionId||x.routeRevision!==p.routeRevision||x.profileRevision!==p.profileRevision)return terminate('reference-changed');
  if(state==='paused'){totals.heldMs+=dt;return view()}
  const safe=x.motionQualified===true&&x.environmentQualified===true&&x.healthWarning===false&&(p.environment==='indoor'||x.roadExerciseClear===true);
  const known=m.heart!==null&&(phase().metric!=='cadence'||m.cadence!==null);
  if(dt>4000){totals.gaps++;totals.heldMs+=dt;lastQualified=false;state='held';reason='clock-gap';return view()}
  if(!safe||!known){
   if(!known)totals.invalidMeasures++;totals.heldMs+=dt;lastQualified=false;state='held';reason=!safe?'conditions-unqualified':'measure-unqualified';return view();
  }
  state='active';reason=null;
  if(!lastQualified){lastQualified=true;totals.heldMs+=dt;return view()}
  const targetMs=phase().seconds*1000;
  let amount=Math.min(dt,Math.max(0,targetMs-phaseMs));
  phaseMs+=amount;totals.qualifiedMs+=amount;
  // Do not advance to another work phase until the synthetic recovery target
  // is reached. Only use unallocated budget; preserve the cooldown.
  if(phaseMs>=targetMs&&phase().role==='recovery'&&m.heart>phase().range[1]){
   const remainingPlan=p.phases.slice(index+1).reduce((a,b)=>a+b.seconds*1000,0);
   const slack=Math.max(0,p.budgetS*1000-totals.qualifiedMs-remainingPlan);
   const extra=Math.min(dt-amount,maxRecoveryExtensionS*1000-extension,slack);
   if(extra>0){extension+=extra;totals.extensionMs+=extra;totals.qualifiedMs+=extra}
   if(extension>=maxRecoveryExtensionS*1000||slack<=extra){moveTo(p.phases.length-1,'recovery-not-achieved');if(state!=='completed'){state='held';reason='work-skipped-recovery';lastQualified=false}}
   return view();
  }
  if(phaseMs>=targetMs){moveTo(index+1,'duration-complete');lastQualified=false;if(state!=='completed'){state='held';reason='phase-transition'}}
  return view();
 }
 function pause(now){ck(['active','held'].includes(state)&&int(now,0,Number.MAX_SAFE_INTEGER)&&now>=last,'invalid-pause');totals.heldMs+=now-last;last=now;state='paused';reason='manual-pause';lastQualified=false;epoch++;return view()}
 function resume(now){ck(state==='paused'&&int(now,0,Number.MAX_SAFE_INTEGER)&&now>=last,'invalid-resume');totals.heldMs+=now-last;last=now;state='held';reason='awaiting-qualified-input';lastQualified=false;epoch++;return view()}
 function stop(){if(['active','held','paused'].includes(state))return terminate('manual-stop');return view()}
 return {start,step,pause,resume,stop,view,summary:()=>({...totals,phaseOutcomes:completed.map(x=>({...x})),state,simulation:true,voiceSent:false,coordinatesExported:false,measurementsExported:false,activePrescription:false})};
}
