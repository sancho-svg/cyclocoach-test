// GHOST-02/05: evidence-bound simulated pre-departure and live suppression.
// This is a contract for synthetic evidence, not a real route clearance or sporting prescription.
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {prepareGhost} from '../banc-r17a-fantome-chronologie/timeline.mjs';
import {inspectStopIntervals} from '../banc-r17t-fantome-intervalles-arrets/intervals.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {createSimulation} from '../banc-r18q-fantome-progression/match.mjs';
const ms=Number.isSafeInteger,hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),str=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(x);
const enc=x=>new TextEncoder().encode(JSON.stringify(x));
export const limits=Object.freeze({planningHorizonMs:30*60000,startToleranceMs:10*60000,roadReviewMs:24*3600000,forecastReviewMs:6*3600000,contextReviewMs:15*60000,resourceReviewMs:30*60000,bufferMs:15*60000,liveObservationMs:3000,maxClockDriftMs:2000,maxParts:10000});
const base={schema:'R18Y-predeparture-v1',simulationOnly:true,activePrescription:false,referenceApproved:false,realExecutionAuthorized:false,exerciseClearance:false,routeFeasibilityProven:false,privateValuesExported:false,timeNeutralized:false,officialResult:false};
const fail=reason=>({...base,status:'defer',reason});
const good=()=>({...base,status:'simulation-review-ready',reason:'fictional-evidence-complete'});
const fresh=(x,now,limit)=>ms(x)&&ms(now)&&x<=now&&now-x<=limit;
const allowedSurface=new Set(['asphalt','tarmac']);
const assetKinds=['map','reference','route','guidance','voice-antoinetest','coach'];
const safeJourney=x=>x?.geometry==='exact-order-fixture'&&x.direction==='forward'&&x.startReviewed===true&&x.finishReviewed===true&&x.approachExcluded===true&&x.noAlternativeRoute===true&&str(x.mapRevision);
const validPart=(s)=>Number.isSafeInteger(s?.from)&&Number.isSafeInteger(s?.to)&&s.from>=0&&s.to>s.from;
// Index ranges represent consecutive original observed segments; no snapping, cuts or reordered edges.
function coverage(parts,last,predicate){
 if(!Array.isArray(parts)||parts.length===0||parts.length>limits.maxParts)return false;
 let next=0;
 for(const p of parts){if(!validPart(p)||p.from!==next||p.to>last||!predicate(p))return false;next=p.to}
 return next===last;
}
function header(p,b,now,limit){
 return p?.source==='simulation-fixture'&&p.referenceKey===b.referenceKey&&p.traceDigest===b.traceDigest&&fresh(p.reviewedAt,now,limit);
}
const roadPart=p=>allowedSurface.has(p.surface)&&p.cyclingAccess==='allowed-fixture'&&p.direction==='forward'&&p.closure==='none-reported-fixture'&&p.restriction==='none-reported-fixture'&&p.geometry==='exact-fixture'&&p.ambiguity===false;
const conditionPart=(p,first,last)=>p.forecastFromMs<=first&&p.forecastToMs>=last&&ms(p.forecastFromMs)&&ms(p.forecastToMs)&&p.referenceConditions==='qualified-fixture'&&p.windRelative==='compatible-fixture'&&p.gusts==='compatible-fixture'&&p.precipitation==='compatible-fixture'&&p.temperature==='compatible-fixture'&&p.visibility==='compatible-fixture'&&p.surfaceReview==='compatible-fixture'&&p.traffic==='compatible-fixture'&&p.equipment==='compatible-fixture'&&p.effortContext==='compatible-fixture';
const contextOK=p=>p?.caution==='no-reported-alert'&&p.recovery==='compatible-fixture'&&p.loadHistory==='qualified-fixture'&&p.availability==='planned-normal-slot'&&p.coachEnvelope==='qualified-fixture'&&p.fatigueReviewed===true&&p.dayReview===true&&p.noExtraTraining===true;
function resourcesOK(p){
 if(!Array.isArray(p?.assets)||p.assets.length!==assetKinds.length||p.offlineVerified!==true||p.noExternalDependency!==true||!str(p.revision))return false;
 const seen=new Set();
 for(const a of p.assets){if(!assetKinds.includes(a.kind)||seen.has(a.kind)||!hex(a.digest)||a.verified!==true)return false;seen.add(a.kind)}
 return seen.size===assetKinds.length;
}
function checks(b,proofs,now){
 if(!proofs||!header(proofs.road,b,now,limits.roadReviewMs)||!safeJourney(proofs.road)||!coverage(proofs.road.parts,b.last,roadPart))return 'route-unqualified';
 if(!header(proofs.conditions,b,now,limits.forecastReviewMs)||!coverage(proofs.conditions.parts,b.last,p=>conditionPart(p,b.start,b.end)))return 'conditions-unqualified';
 if(!header(proofs.context,b,now,limits.contextReviewMs)||!contextOK(proofs.context))return 'recovery-or-training-unqualified';
 if(!header(proofs.resources,b,now,limits.resourceReviewMs)||!resourcesOK(proofs.resources))return 'offline-resources-unqualified';
 return null;
}
export async function inspectOriginal({mode,raw,referenceKey,active=()=>true}={}){
 if(mode!=='simulation'||!hex(referenceKey)||!(raw instanceof ArrayBuffer)||raw.byteLength<14||raw.byteLength>16*1024*1024||!active())return fail('invalid-original-request');
 try{
  const stable=raw.slice(0),prepared=await prepareGhost({raw:stable,expectedHash:referenceKey,active});
  if(!prepared.fullElapsedReplayCandidate||prepared.trace?.timerStrict!==true||prepared.trace.pauseS!==0)return fail('strict-whole-no-pause-required');
  const stop=inspectStopIntervals(readFIT(stable),{active});
  if(stop.status!=='no-long-timer-stop-observed'||stop.motionUncertain!==false)return fail('pause-evidence-unqualified');
  // Also reject non-invertible progress in the exact R18Q simulation engine.
  createSimulation(prepared.trace);
  const traceDigest=await hash(enc({schema:'R18Y-exact-observed-trace-v1',points:prepared.trace.points}));
  if(!active()||await hash(raw)!==referenceKey)return fail('original-integrity-failure');
  return {...good(),trace:prepared.trace,privateBinding:{referenceKey,traceDigest,last:prepared.trace.points.length-1,elapsedS:prepared.trace.elapsedS},originalPreserved:true};
 }catch{return fail('original-integrity-or-trace-failure')}
}
// This public helper is for building synthetic test proofs only. No raw or identity is included in summaries.
export async function preparePredeparture({mode,raw,referenceKey,now,plannedStartMs,plannedDurationMs,proofs,active=()=>true}={}){
 if(mode!=='simulation'||!ms(now)||!ms(plannedStartMs)||plannedStartMs<now||plannedStartMs-now>limits.planningHorizonMs||!ms(plannedDurationMs)||plannedDurationMs<60000||plannedDurationMs>86400000||!active())return fail('invalid-planning-window');
 // Capture a private immutable copy before the asynchronous checks.
 try{proofs=structuredClone(proofs)}catch{return fail('invalid-proof')}
 const x=await inspectOriginal({mode,raw,referenceKey,active});
 if(!x.privateBinding)return x;
 // Horizon includes both time tolerance and a conservative buffer; no promise of journey duration.
 if(plannedDurationMs<x.privateBinding.elapsedS*1000)return fail('planned-duration-insufficient');
 const binding={...x.privateBinding,start:plannedStartMs,end:plannedStartMs+limits.startToleranceMs+plannedDurationMs+limits.bufferMs};
 if(!ms(binding.end))return fail('invalid-planning-window');
 const reason=checks(binding,proofs,now);if(reason)return fail(reason);
 if(!active())return fail('interrupted');
 const reviewKey=await hash(enc({binding,proofs}));
 if(!active())return fail('interrupted');
 const engine=createSimulation(x.trace);
 let started=false,terminal=false,lastWall=now,wallOrigin=null,monoOrigin=null;
 const privateCheck=()=>({...base,status:'defer',reason:'day-review-required'});
 const liveOK=(l,wallMs)=>l?.source==='simulation-fixture'&&l.reviewKey===reviewKey&&fresh(l.observedAt,wallMs,limits.liveObservationMs)&&l.referenceKey===binding.referenceKey&&l.traceDigest===binding.traceDigest&&l.resourceRevision===proofs.resources.revision&&l.safety==='clear-fixture'&&l.gpsReliable===true&&l.heartReliable===true&&l.cadenceReliable===true&&l.conditionsChanged===false&&l.routeChanged===false&&l.coachEnvelopeValid===true;
 const wrap=(r,suppressed=false)=>({...r,...base,status:r.status,ghostSuppressed:suppressed||!r.display,timeAdvice:null,catchUpInstruction:false,ordinaryNavigationUnaffected:true});
 const stopNow=reason=>{terminal=true;engine.interrupt();return wrap({status:'non-comparable',reason,display:null},true)};
 function begin({wallMs,fix,live,explicit=false,atOriginalStart=false}={}){
  if(terminal||started)return wrap({status:'not-started',reason:'already-used',display:null},true);
  if(!ms(wallMs)||wallMs<lastWall||wallMs<binding.start||wallMs>binding.start+limits.startToleranceMs||checks(binding,proofs,wallMs)||explicit!==true||atOriginalStart!==true||!liveOK(live,wallMs))return wrap({...privateCheck(),display:null},true);
  const r=engine.begin(fix);lastWall=wallMs;
  if(r.status==='aligning'){started=true;wallOrigin=wallMs;monoOrigin=fix.monoMs}
  return wrap(r);
 }
 function update({wallMs,fix,live}={}){
  if(!started||terminal)return wrap({status:'non-comparable',reason:'not-running',display:null},true);
  if(!ms(wallMs)||wallMs<lastWall||wallMs>binding.end||!Number.isFinite(fix?.monoMs)||Math.abs((wallMs-wallOrigin)-(fix.monoMs-monoOrigin))>limits.maxClockDriftMs)return stopNow('clock-or-horizon-unqualified');
  lastWall=wallMs;
  if(live?.routeChanged===true||live?.conditionsChanged===true||live?.safety==='danger'||live?.coachEnvelopeValid===false||fix?.detour===true)return stopNow('safety-or-route-changed');
  // Hidden while traffic, descent, crossing, poor sensors, unknown situation. No countdown for traffic.
  const suppressed=!liveOK(live,wallMs);
  const r=engine.update(suppressed?{...fix,unsafe:true}:fix);
  if(r.status==='complete'||r.status==='non-comparable')terminal=true;
  return wrap(r,suppressed);
 }
 return {...good(),originalPreserved:true,createNoActivePrescription:true,privateReviewKey:reviewKey,session:Object.freeze({begin,update,interrupt:()=>stopNow('user-interrupted')})};
}
export function publicSummary(r){return {...base,status:r?.status??'defer',reason:r?.reason??'unknown',originalPreserved:r?.originalPreserved===true,activePrescription:false}}
