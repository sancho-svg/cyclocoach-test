// R14O — structured guided workout format, simulation only.
// Durations and targets are supplied by an explicitly synthetic profile.
// This module never derives safe intensities or durations from age/HRmax.
import {chooseGuidedTheme,themeCatalog} from '../banc-r14n-themes-guides/themes.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b,token=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(x);
const definitions={
 'effort-recovery':{pattern:['work','recovery'],metric:'heart',repeat:true},
 'easy-endurance':{pattern:['steady'],metric:'heart'},
 'progressive-cadence':{pattern:['progressive','recovery'],metric:'cadence',repeat:true},
 'pedaling-fluidity':{pattern:['work','recovery'],metric:'cadence',repeat:true},
 'force-endurance':{pattern:['work','recovery'],metric:'cadence',repeat:true},
 'sustained-effort':{pattern:['steady','recovery'],metric:'heart',repeat:true},
 'climbing-endurance':{pattern:['steady','recovery'],metric:'heart',repeat:true,climb:true},
 'gear-management':{pattern:['work','recovery'],metric:'cadence',repeat:true},
 'effort-economy':{pattern:['steady'],metric:'heart'},
 'late-session-consistency':{pattern:['steady','recovery','steady'],metric:'heart'},
 'progressive-effort':{pattern:['progressive','recovery'],metric:'heart',repeat:true},
 'active-recovery':{pattern:['easy'],metric:'heart'}
};
const limits={heart:[35,220],cadence:[15,220]};
const validRange=(r,k)=>Array.isArray(r)&&r.length===2&&r.every(x=>int(x,...limits[k]))&&r[0]<=r[1];
export function buildGuidedProtocol({selection,profile,sessionId,routeRevision,environment,routeQualification,mode}={}){
 ck(mode==='simulation'&&token(sessionId)&&token(routeRevision)&&['road','indoor'].includes(environment),'simulation-required');
 const chosen=chooseGuidedTheme(selection),id=chosen.theme?.id;
 ck(id&&definitions[id]&&chosen.reason!=='no-qualified-guided-appointment','theme-not-qualified');
 const d=definitions[id],p=profile;
 ck(p?.source==='simulation-fixture'&&token(p.revision)&&p.themeId===id&&p.environment===environment&&p.routeRevision===routeRevision,'profile-not-bound');
 ck(int(p.budgetS,120,21600)&&int(p.warmupS,60,3600)&&int(p.cooldownS,60,3600)&&int(p.repeats,1,d.repeat?12:1)&&p.durations&&p.targets,'invalid-profile');
 ck(validRange(p.heartCeiling,'heart')&&p.heartCeiling[0]===p.heartCeiling[1],'invalid-ceiling');
 const cap=p.heartCeiling[0],phaseList=['warmup',...Array.from({length:p.repeats},()=>d.pattern).flat(),'cooldown'];
 if(environment==='road'){
  ck(routeQualification?.source==='simulation-fixture'&&routeQualification.routeRevision===routeRevision&&routeQualification.asphaltVerified===true&&routeQualification.safeExerciseWindowsVerified===true&&(!d.climb||routeQualification.climbVerified===true),'route-not-qualified');
 }
 let elapsed=0;
 const phases=phaseList.map((role,i)=>{
  const seconds=role==='warmup'?p.warmupS:role==='cooldown'?p.cooldownS:p.durations[role];
  ck(int(seconds,30,7200),'invalid-phase-duration');
  const target=p.targets[role],metric=['warmup','recovery','cooldown','easy'].includes(role)?'heart':d.metric;
  ck(target?.metric===metric&&validRange(target.range,metric),'invalid-phase-target');
  ck(metric!=='heart'||target.range[1]<=cap,'above-profile-ceiling');
  const q={id:'phase-'+(i+1),role,seconds,startS:elapsed,endS:elapsed+seconds,metric,range:[...target.range],heartCeiling:cap,allowIncrease:!['recovery','cooldown','easy'].includes(role)&&role!=='warmup'};
  elapsed+=seconds;return q;
 });
 ck(elapsed<=p.budgetS,'over-budget');
 // Recovery and warmup may not demand a higher HR than any main HR work phase.
 const main=phases.filter(x=>['work','steady','progressive'].includes(x.role)&&x.metric==='heart');
 if(main.length){const min=Math.min(...main.map(x=>x.range[0]));ck(phases.filter(x=>['warmup','recovery','cooldown'].includes(x.role)).every(x=>x.range[1]<=min),'recovery-target-conflict')}
 return {schema:'R14O-guided-protocol-v1',mode,sessionId,routeRevision,profileRevision:p.revision,themeId:id,environment,phases,totalS:elapsed,budgetS:p.budgetS,simulation:true,activePrescription:false,exerciseClearance:false,actualAudioEnabled:false};
}
export function protocolSummary(p){return {schema:p.schema,themeId:p.themeId,phases:p.phases.length,totalS:p.totalS,simulation:true,targetsExported:false,activePrescription:false}}
