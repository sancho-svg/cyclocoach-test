// R14V — local COROS settings worksheet, no access to COROS account or DURA.
// Never guess default percentages, the selected model, or display rounding.
import {reviewCardiacReferences} from '../banc-r14u-references-cardiaques/review.mjs';
const ck=(v,m)=>{if(!v)throw Error(m)},int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b,token=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const models=['max','reserve','threshold'],keys=['rest','threshold','max'];
const rounding={nearest:Math.round,ceil:Math.ceil,floor:Math.floor};
function cutpoints(settings,refs){
 return settings.percentBasisPoints.map(p=>{
  const raw=settings.model==='max'?refs.max*p/10000:settings.model==='reserve'?refs.rest+(refs.max-refs.rest)*p/10000:refs.threshold*p/10000;
  return rounding[settings.rounding](raw);
 });
}
const increasing=a=>a.every((v,i)=>!i||v>a[i-1]);
function zones(cuts,labels){return labels.map((label,i)=>({zone:i+1,label,lower:i?cuts[i-1]:null,upper:i<cuts.length?cuts[i]-1:null}))}
export function prepareCorosWorksheet({mode,current,observations,now,settings,confirmation}={}){
 ck(mode==='simulation','simulation-required');
 const r=reviewCardiacReferences({mode,current,observations,now});
 const base={schema:'R14V-coros-worksheet-v1',simulation:true,automaticUpdate:false,corosAccountAccessed:false,duraSyncVerified:false,activePrescription:false,source:'https://support.coros.com/hc/fr/articles/15285260697876-Page-de-profil'};
 const refuse=reason=>({...base,status:'review-required',reason,rows:[],references:[]});
 if(!r.consistent)return refuse('inconsistent-reference-candidates');
 if(!settings||settings.source!=='simulation-fixture'||settings.profileRevision!==current.revision||settings.device!=='DURA'||settings.modelVerified!==true||settings.roundingVerified!==true||settings.boundaryConvention!=='inclusive-lower-open-extremes'||!models.includes(settings.model)||!Object.hasOwn(rounding,settings.rounding))return refuse('settings-unqualified');
 const ps=settings.percentBasisPoints,old=settings.currentLowerCutpoints,labels=settings.labels;
 if(!Array.isArray(ps)||ps.length<1||ps.length>9||!ps.every(x=>int(x,1,20000))||!increasing(ps)||!Array.isArray(old)||old.length!==ps.length||!old.every(x=>int(x,30,230))||!increasing(old)||!Array.isArray(labels)||labels.length!==ps.length+1||!labels.every(x=>typeof x==='string'&&x.trim().length>0&&x.length<=60))return refuse('settings-incomplete');
 if(JSON.stringify(cutpoints(settings,current))!==JSON.stringify(old))return refuse('current-displayed-zones-do-not-match');
 if(!confirmation||confirmation.source!=='simulation-fixture'||confirmation.profileRevision!==current.revision||confirmation.independentReviewVerified!==true||!token(confirmation.id)||!Array.isArray(confirmation.accepted)||confirmation.accepted.length>3)return refuse('reference-confirmation-missing');
 const refs={rest:current.rest,threshold:current.threshold,max:current.max},seen=new Set();
 for(const a of confirmation.accepted){
  if(!a||!keys.includes(a.kind)||seen.has(a.kind)||!int(a.value,30,230)||a.independentValueVerified!==true)return refuse('invalid-confirmation');
  seen.add(a.kind);const candidate=r.rows[a.kind].candidate;
  if(candidate===null||a.kind==='max'&&a.value<candidate||a.kind!=='max'&&a.value!==candidate)return refuse('confirmation-not-supported');
  refs[a.kind]=a.value;
 }
 if(!(refs.rest<refs.threshold&&refs.threshold<refs.max))return refuse('inconsistent-confirmed-references');
 if(!seen.size)return {...base,status:'no-change',reason:'no-confirmed-change',rows:[],references:[]};
 const next=cutpoints(settings,refs);if(!increasing(next)||!next.every(x=>int(x,30,230)))return refuse('new-boundaries-invalid');
 const a=zones(old,labels),b=zones(next,labels);
 return {...base,status:'worksheet-preview',reason:'confirmed-reference-simulation',model:settings.model,rounding:settings.rounding,references:keys.map(k=>({kind:k,previous:current[k],proposed:refs[k],changed:current[k]!==refs[k]})),rows:a.map((x,i)=>({zone:x.zone,label:x.label,previous:{lower:x.lower,upper:x.upper},proposed:{lower:b[i].lower,upper:b[i].upper},changed:x.lower!==b[i].lower||x.upper!==b[i].upper})),instructions:['Dans COROS, ouvrir Profil > Paramètres > Zones de fréquence cardiaque.','Vérifier le modèle de zones sélectionné et les pourcentages existants.','Reporter uniquement les références confirmées et comparer les limites affichées.','Synchroniser le DURA, puis vérifier les zones ; si elles divergent, ne pas considérer la fiche comme validée.'],manualVerificationRequired:true};
}
export function publicSummary(r){return {schema:r.schema,status:r.status,simulation:true,zoneCount:r.rows.length,personalValuesExported:false,automaticUpdate:false,duraSyncVerified:false}}
