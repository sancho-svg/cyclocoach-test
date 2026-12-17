// Inputs are already authenticated and linked by upstream logic. No network or storage.
const valid=n=>Number.isFinite(n)&&n>0;
const present=n=>n!==null&&n!==undefined;
const stamp=n=>Number.isSafeInteger(n)&&n>0;
const kcal=n=>valid(n)&&n<65535;
const rate=(value,ms)=>valid(ms)&&valid(value)?value*3600000/ms:null;

export function energy(fit,summary=null){
 const base={kcal:null,perHour:null,source:null,timer:null,status:'unavailable'};
 if(summary!==null&&(summary?.signature!==fit.signature||!fit.signature||
    summary?.scope!=='activity'||summary?.unit!=='kcal'))return {...base,status:'unlinked'};
 const a=fit.kcal,b=summary?.kcal;
 if(present(a)&&!kcal(a)||present(b)&&!kcal(b))return {...base,status:'invalid'};
 if(kcal(a)&&kcal(b)&&Math.round(a)!==Math.round(b))
  return {...base,status:'conflict',sources:{fit:a,coros:b}};
 if(!kcal(a)&&!kcal(b))return base;
 const value=a??b,ms=stamp(fit.timer)&&fit.timer<=fit.elapsed?fit.timer:null;
 return {kcal:value,timer:ms,perHour:rate(value,ms),
  source:kcal(a)?kcal(b)?'FIT+COROS':'FIT':'COROS',status:ms?'ok':'invalid-time'};
}

// In-memory candidates only. Ambiguous overlapping recordings stay outside totals.
// Source hashes are kept to allow inspection without leaking them in CLI output.
export function inventory(files,summaries=[]){
 const groups=new Map(),origins=new Map();
 for(const f of files){
  if(!f.signature||!f.raw||!stamp(f.start)||!stamp(f.elapsed))throw Error('invalid-input');
  if(!groups.has(f.signature))groups.set(f.signature,{fit:f,originals:new Set(),blocked:false});
  groups.get(f.signature).originals.add(f.raw);
 }
 for(const s of summaries){
  const g=groups.get(s.signature);if(!g)throw Error('unknown-summary');
  if(g.summary&&['scope','unit','kcal','id'].some(k=>g.summary[k]!==s[k]))g.blocked=true;
  g.summary=s;
  if(typeof s.id==='string'&&s.id.trim()){
   const prev=origins.get(s.id);
   if(prev&&prev!==g)prev.blocked=g.blocked=true;
   origins.set(s.id,g);
  }
 }
 const list=[...groups.values()].sort((a,b)=>a.fit.start-b.fit.start);
 let latest=null,end=-Infinity;
 for(const g of list){
  if(g.fit.start<end)latest.blocked=g.blocked=true;
  const until=g.fit.start+g.fit.elapsed;
  if(until>end){end=until;latest=g}
 }
 return list.map(g=>({fit:g.fit,originals:[...g.originals].sort(),
  result:g.blocked?{status:'ambiguous',kcal:null,timer:null,perHour:null}:energy(g.fit,g.summary)}));
}

export function totals(list){
 const byKind={};
 for(const {fit,result:r} of list){
  if(!['road','indoor','virtual'].includes(fit.kind))throw Error('type');
  const t=byKind[fit.kind]??={activities:0,withKcal:0,withRate:0,blocked:0,kcal:null,matchedKcal:0,ms:0,perHour:null};
  t.activities++;
  if(r.status==='ambiguous')t.blocked++;
  if(!valid(r.kcal))continue;
  t.withKcal++;t.kcal=(t.kcal??0)+r.kcal;
  if(valid(r.timer)){t.withRate++;t.matchedKcal+=r.kcal;t.ms+=r.timer}
  t.perHour=rate(t.matchedKcal,t.ms);
 }
 return byKind;
}

// Available observations only. An explicit zero bpm marks missing signal.
export function postRide(initial,samples){
 const drop=sec=>{
  const bpm=samples?.[sec-1];
  return valid(initial)&&initial<255&&valid(bpm)&&bpm<255?initial-bpm:null;
 };
 return {oneMinute:drop(60),twoMinutes:drop(120)};
}

// Eligibility is decided outside this module, never infer weather or route from calories.
export function comparison(target,history){
 if(target.result.status!=='ok')return {reason:'target-unavailable',count:0};
 const eligible=history.filter(({entry:e,sameRoute,sameDirection,contextQualified})=>
  sameRoute===true&&sameDirection===true&&contextQualified===true&&
  e.fit.kind===target.fit.kind&&e.fit.start+e.fit.elapsed<=target.fit.start&&
  e.result.status==='ok');
 const peers=[...new Map(eligible.map(({entry:e})=>[e.fit.signature,e])).values()];
 if(!peers.length)return {reason:'no-comparable-history',count:0};
 const mean=totals(peers)[target.fit.kind].perHour;
 return {count:peers.length,starts:peers.map(e=>e.fit.start),referencePerHour:mean,
  differencePerHour:target.result.perHour-mean};
}
