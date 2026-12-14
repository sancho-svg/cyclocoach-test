// R8E: non-mutating validation of the seven observed legacy categories.
// Unknown categories/fields remain quarantined, not dropped or silently converted.
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const num=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
const int=(x,a,b)=>Number.isInteger(x)&&num(x,a,b);
const id=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const stamp=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const keys=(x,allowed,required=allowed)=>object(x)&&Object.keys(x).every(k=>allowed.includes(k))&&required.every(k=>Object.hasOwn(x,k));
const range=(x,max)=>x===null||(Array.isArray(x)&&x.length===2&&x.every(n=>num(n,0,max))&&x[0]<=x[1]);
const optional=(x,f)=>x===null||f(x);
const distinct=a=>new Set(a).size===a.length;
const grid=x=>Array.isArray(x)&&x.length===7&&x.every(r=>Array.isArray(r)&&r.length===4&&r.every((n,i)=>num(n,0,200)&&(!i||n>=r[i-1])));
const experiment=x=>keys(x,['label','rpms'])&&['1–2 %','3–4 %','5–6 %','7–8 %','9–10 %','11 % et +'].includes(x.label)&&Array.isArray(x.rpms)&&x.rpms.length===2&&x.rpms.every(n=>int(n,30,150))&&x.rpms[1]-x.rpms[0]>=3;
const validators={
 profile:v=>keys(v,['rest','max','threshold'])&&[v.rest,v.max,v.threshold].every(x=>int(x,35,220))&&v.rest<v.threshold&&v.threshold<=v.max,
 athlete:v=>keys(v,['weight','height','goal'])&&num(v.weight,30,250)&&num(v.height,100,230)&&['endurance','cadence'].includes(v.goal),
 availability:v=>object(v)&&Object.entries(v).every(([d,n])=>day(d)&&int(n,0,600)),
 feelings:v=>object(v)&&Object.entries(v).every(([k,x])=>id(k)&&keys(x,['effort','comfort','legs'])&&int(x.effort,0,10)&&['comfortable','high','low'].includes(x.comfort)&&['fresh','normal','heavy','pain'].includes(x.legs)),
 weather:v=>object(v)&&Object.entries(v).every(([k,w])=>id(k)&&keys(w,['wind','gust','temp','direction','rain','source','humidity','samples','precipitationMm'],['wind','gust','temp','rain'])&&optional(w.wind,x=>num(x,0,200))&&optional(w.gust,x=>num(x,0,300))&&optional(w.temp,x=>num(x,-50,60))&&(!Object.hasOwn(w,'direction')||optional(w.direction,x=>num(x,0,359)))&&(w.wind===null||w.gust===null||w.gust>=w.wind)&&['unknown','dry','rain','storm'].includes(w.rain)&&(!Object.hasOwn(w,'source')||w.source==='open-meteo-archive')&&['humidity','samples','precipitationMm'].every(k=>!Object.hasOwn(w,k)||w.source==='open-meteo-archive')&&(!Object.hasOwn(w,'humidity')||optional(w.humidity,x=>num(x,0,100)))&&(!Object.hasOwn(w,'samples')||optional(w.samples,x=>int(x,1,24)))&&(!Object.hasOwn(w,'precipitationMm')||optional(w.precipitationMm,x=>num(x,0,3000)))),
 tracking:v=>keys(v,['weights','targets'])&&Array.isArray(v.weights)&&Array.isArray(v.targets)&&v.weights.every(w=>keys(w,['date','kg'])&&day(w.date)&&num(w.kg,30,250))&&distinct(v.weights.map(w=>w.date))&&v.targets.every(t=>keys(t,['kind','start','end','target'])&&['km','gain','longest'].includes(t.kind)&&day(t.start)&&day(t.end)&&t.end>=t.start&&num(t.target,1,1000000)),
 sessions:v=>Array.isArray(v)&&v.length<=10000&&v.every(s=>keys(s,['created','type','minutes','km','gain','hr','cadenceTargets','reasons','experiment','day','rideId'],['created','type','minutes','km','gain','hr'])&&stamp(s.created)&&['endurance','cadence','récupération','repos','expérimentation'].includes(s.type)&&int(s.minutes,0,600)&&range(s.km,1000)&&range(s.gain,30000)&&range(s.hr,220)&&(!Object.hasOwn(s,'cadenceTargets')||grid(s.cadenceTargets))&&(!Object.hasOwn(s,'reasons')||(Array.isArray(s.reasons)&&s.reasons.length<=30&&s.reasons.every(x=>typeof x==='string'&&x.length<=1000)))&&(!Object.hasOwn(s,'experiment')||experiment(s.experiment))&&(!Object.hasOwn(s,'day')||day(s.day))&&(!Object.hasOwn(s,'rideId')||id(s.rideId)))&&distinct(v.map(s=>s.created))
};
export function auditSettings(settings){
 if(!Array.isArray(settings)||settings.length>256)throw Error('Paramètres hors limites');
 const seen=new Set(),categories=Object.fromEntries(Object.keys(validators).map(k=>[k,'absent']));
 let valid=0,invalid=0,unknown=0,duplicates=0;
 for(const s of settings){
  if(!keys(s,['id','value'])||typeof s.id!=='string'){invalid++;continue;}
  if(seen.has(s.id)){duplicates++;if(Object.hasOwn(categories,s.id))categories[s.id]='duplicate';continue;}seen.add(s.id);
  if(!Object.hasOwn(validators,s.id)){unknown++;continue;}
  if(validators[s.id](s.value)){valid++;categories[s.id]='valid';}else{invalid++;categories[s.id]='review-required';}
 }
 const qualified=invalid===0&&unknown===0&&duplicates===0;
 return {schema:'R8E-settings-audit-v1',entries:settings.length,valid,invalid,unknown,duplicates,categories,settingsValuesValidated:qualified,valuesPreservedWithoutConversion:true,restoreAuthorized:false,persisted:false,learningEligible:false};
}
