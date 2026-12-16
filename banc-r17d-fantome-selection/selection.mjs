// R17D — fixture-only selection against an explicit preparatory envelope.
import {assessPauses} from '../banc-r17j-fantome-sans-pause/pauses.mjs';
import {prepareGhost} from '../banc-r17a-fantome-chronologie/timeline.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),range=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b,E=631065600000;
const bounds=(v,a,b)=>Array.isArray(v)&&v.length===2&&range(v[0],a,b)&&range(v[1],v[0],b);
export function shortlist({mode,catalog,limits,now,used=[]}={}){
 ck(mode==='simulation'&&Number.isSafeInteger(now)&&catalog?.manifest?.schema==='R8F-private-manifest-v1'&&Array.isArray(catalog.source)&&catalog.source.length===3&&catalog.source.every(hex)&&Array.isArray(catalog.manifest.activities)&&catalog.manifest.activities.length<=10000,'fixture-catalog-required');
 ck(bounds(limits?.durationMinutes,1,1440)&&bounds(limits?.distanceKm,1,300)&&bounds(limits?.ascentM,0,20000)&&bounds(limits?.ageDays,1,3650)&&Array.isArray(used)&&used.every(hex)&&new Set(used).size===used.length,'invalid-limits');
 const seen=new Set(),out=[],today=Date.parse(localDay(now)+'T00:00:00Z');
 for(const a of catalog.manifest.activities){
  ck(hex(a.primary?.id)&&!seen.has(a.primary.id)&&['road','indoor','virtual'].includes(a.kind),'invalid-entry');seen.add(a.primary.id);
  if(a.kind!=='road'||used.includes(a.primary.id))continue;
  const k=JSON.parse(a.reviewKey);
  ck(Array.isArray(k)&&k.length===7&&Number.isSafeInteger(k[0])&&Number.isSafeInteger(k[1])&&range(k[2],1,k[1])&&range(k[3],0,30000000)&&k[4]===2&&k[6]==='road','invalid-road-metadata');
  const date=localDay(E+k[0]*1000),age=(today-Date.parse(date+'T00:00:00Z'))/86400000;
  if(E+k[0]*1000+k[1]>now||!range(age,...limits.ageDays)||!range(k[2]/60000,...limits.durationMinutes)||!range(k[3]/100000,...limits.distanceKm))continue;
  // Prefer a representative historical duration, not a speed record.
  const target=(limits.durationMinutes[0]+limits.durationMinutes[1])/2;
  out.push({id:a.primary.id,date,age,durationMinutes:k[2]/60000,distanceKm:k[3]/100000,reviewKey:a.reviewKey,source:a.primary.source,declaredPauseMs:k[1]-k[2],durationDeviation:Math.abs(k[2]/60000-target)});
 }
 out.sort((a,b)=>Number(a.declaredPauseMs!==0)-Number(b.declaredPauseMs!==0)||a.durationDeviation-b.durationDeviation||a.age-b.age||a.id.localeCompare(b.id));
 return {schema:'R17D-shortlist-v1',source:[...catalog.source],candidates:out.slice(0,12),matchingMetadata:out.length,limits:structuredClone(limits),simulation:true,activePrescription:false};
}
export async function selectGhost({mode,catalog,limits,now,used=[],resolveOriginal,active=()=>true}={}){
 ck(typeof resolveOriginal==='function'&&active(),'resolver-required');
 const list=shortlist({mode,catalog,limits,now,used}),rejected={};let inspected=0,best=null;
 const exclude=reason=>{rejected[reason]=(rejected[reason]??0)+1};
 for(const c of list.candidates){
  ck(active(),'interrupted');const raw=await resolveOriginal(c.id,c.source);ck(active(),'interrupted');inspected++;
  if(raw===null){exclude('original-unavailable');continue}
  // A mismatching hash/CRC is a hard integrity error, not a reason to silently select another file.
  const r=await prepareGhost({raw,expectedHash:c.id,active});
  if(!r.fullElapsedReplayCandidate){exclude(r.reason);continue}
  const messages=readFIT(raw),s=messages.find(x=>x.global===18).fields,k=JSON.parse(c.reviewKey);
  ck(s[2]===k[0]&&s[7]===k[1]&&s[8]===k[2]&&s[9]===k[3],'metadata-divergent');
  const ascent=s[22];
  if(!Number.isSafeInteger(ascent)||ascent<0||ascent>=65535){exclude('ascent-unavailable');continue}
  if(!range(ascent,...limits.ascentM)){exclude('ascent-outside-envelope');continue}
  if(!range(r.trace.lengthM/1000,...limits.distanceKm)){exclude('gps-distance-outside-envelope');continue}
  ck(active(),'interrupted');
  const pauseEvidence=assessPauses(messages,r.trace,{active});
  if(pauseEvidence.tier===null){exclude(pauseEvidence.reason);continue}
  if(!best||pauseEvidence.tier<best.pauseEvidence.tier)best={...c,ascentM:ascent,trace:r.trace,pauseEvidence};
  if(best.pauseEvidence.tier===1)break;
 }
 if(best&&best.pauseEvidence.tier!==1&&list.matchingMetadata>list.candidates.length){exclude('better-reference-not-ruled-out');best=null}
 if(best)return {schema:'R17D-selection-v1',status:'fixture-candidate',candidate:best,source:list.source,inspected,rejected,matchingMetadata:list.matchingMetadata,simulation:true,routeFeasibilityVerified:false,weatherQualified:false,activePrescription:false,originalModified:false};
 return {schema:'R17D-selection-v1',status:'no-qualified-candidate',candidate:null,source:list.source,inspected,rejected,matchingMetadata:list.matchingMetadata,simulation:true,routeFeasibilityVerified:false,weatherQualified:false,activePrescription:false,originalModified:false};
}
export function publicSummary(r){return {schema:r.schema,status:r.status,inspected:r.inspected,matchingMetadata:r.matchingMetadata,rejected:r.rejected,candidateAvailable:!!r.candidate,pausePreferenceTier:r.candidate?.pauseEvidence?.tier??null,routeFeasibilityVerified:false,weatherQualified:false,activePrescription:false,simulation:true,privateValuesExported:false}}
