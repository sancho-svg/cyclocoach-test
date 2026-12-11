// A15 — isolated descriptive simulation. Existing A14 records remain byte-for-byte unchanged.
const M='simulation',ENGINE='A15-hr-reserve-v1',round=x=>Math.round(x*100)/100,fail=m=>{throw Error(m)},clone=structuredClone;
const hr=x=>Number.isInteger(x)&&x>=35&&x<=220;
const pairOK=(p,r,m)=>hr(p.a)&&hr(p.b)&&p.a>=r&&p.a<=m&&p.b>=r&&p.b<=m;
export function intervalLoad({verified,timer,intervals},profile){
 if(typeof verified!=='boolean'||!(timer===null||Number.isFinite(timer)&&timer>=0&&timer<=86400)||!Array.isArray(intervals)||intervals.length>86400)fail('Chronologie charge invalide');
 if(verified&&(!Number.isInteger(timer)||intervals.length>timer)||!verified&&intervals.length)fail('Durée ou couverture incohérente');
 if(intervals.some(p=>!p||!hr(p.a)||!hr(p.b)))fail('Bornes cardiaques non qualifiées');
 const r=profile?.rest?.value,m=profile?.max?.value,validProfile=Number.isInteger(r)&&Number.isInteger(m)&&r>=30&&m<=220&&m-r>=30;
 const evaluate=(r,m)=>{let seconds=0,weighted=0,heart=0;for(const p of intervals){if(!pairOK(p,r,m))continue;seconds++;weighted+=50*(((p.a-r)/(m-r))**2+((p.b-r)/(m-r))**2);heart+=(p.a+p.b)/2;}
  const coverage=timer>0?round(100*seconds/timer):null,adequate=verified&&timer>0&&seconds/timer>=.9;
  return {validSeconds:seconds,excludedSeconds:intervals.length-seconds,missingSeconds:timer===null?null:timer-intervals.length,coveragePercent:coverage,weightedSeconds:weighted,observedPoints:seconds?round(weighted/60):null,points:adequate?round(weighted/60):null,complete:verified&&timer>0&&seconds===timer,meanHeart:seconds?round(heart/seconds):null};};
 const personal=validProfile?evaluate(r,m):null,legacy=evaluate(60,180);
 let sameSupport=0,old=0,current=0; if(validProfile)for(const p of intervals){if(!pairOK(p,r,m)||!pairOK(p,60,180))continue;sameSupport++;old+=50*(((p.a-60)/120)**2+((p.b-60)/120)**2);current+=50*(((p.a-r)/(m-r))**2+((p.b-r)/(m-r))**2);}
 return {engine:ENGINE,mode:M,verified,timerSeconds:timer,qualifiedHeartSeconds:intervals.length,profile:validProfile?{version:profile.version,rest:clone(profile.rest),max:clone(profile.max),threshold:clone(profile.threshold??null)}:null,personal,legacy:{...legacy,profile:'fictif-60-180-v1'},matched:{seconds:sameSupport,personalPoints:sameSupport?round(current/60):null,legacyPoints:sameSupport?round(old/60):null},reason:!verified?'Chronomètre non vérifié':!validProfile?'Profil historique indisponible ou incompatible':personal.points===null?'Couverture FC inférieure à 90 %':'Indice descriptif observé, non extrapolé',activated:false,coachEligible:false,gridChangeAllowed:false};
}
export function localTimeline(doc){const timer=doc.actualSeconds;if(timer===null)return {verified:false,timer:null,intervals:[]};let observed=0;const intervals=[];for(let i=1;i<doc.frames.length;i++){const a=doc.frames[i-1],b=doc.frames[i];if(a.epoch!==b.epoch||b.sampleAt-a.sampleAt!==1000)continue;observed++;if(hr(a.heart)&&hr(b.heart))intervals.push({a:a.heart,b:b.heart});}if(observed>timer)fail('Durée locale inférieure aux observations');return {verified:true,timer,intervals};}
export function createPersonalLoad({mode,history,registry,detail,readFIT,records,heartTimeline}={}){
 if(mode!==M||typeof history?.get!=='function'||typeof history?.validate!=='function'||typeof registry?.original!=='function'||typeof detail?.analyze!=='function'||[readFIT,records,heartTimeline].some(x=>typeof x!=='function'))fail('Moteurs de simulation requis');
 async function generate(state,id,version){const s=clone(state),rec=await history.get(s,id,version),b=rec.body,r=b.report;
  let t,source,elapsed;
  if(r.source.primary==='FIT'){const buffer=await registry.original(s.base.registry,id);const q=detail.analyze(buffer),messages=readFIT(buffer);t=heartTimeline(messages,records(messages),q);source='FIT';elapsed=q.elapsedSeconds;}
  else if(r.source.primary==='local'){const doc=s.base.registry.events.find(e=>e.kind==='local'&&e.doc.id===id)?.doc;if(!doc)fail('Original local absent');t=localTimeline(doc);source='local';elapsed=doc.elapsedSeconds;}
  else fail('Source non reconnue');
  const section=r.sections[3],mean=t.intervals.length?round(t.intervals.reduce((sum,p)=>sum+(p.a+p.b)/2,0)/t.intervals.length):null;
  if(t.verified&&(section.seconds!==t.intervals.length||section.mean!==mean))fail('Divergence avec rapport historique FC');
  return {...intervalLoad(t,r.profileSnapshot),id,version:b.version,reportDigest:rec.digest,source,sourceRevision:b.sourceRevision,startMs:b.startMs,elapsedSeconds:elapsed,originalIds:clone(r.source.originalIds),historicalProfileDate:r.profileDate};
 }
 return Object.freeze({generate});
}
