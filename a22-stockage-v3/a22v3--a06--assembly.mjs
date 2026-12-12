import {createRegulationBridge} from './a22v3--a06--regulation-policy.mjs';
// A02: simulated prescription and acknowledgement bridge; no real audio or data.
// A02 fork of PA05 remains the single owner of session, sensor and delivery queue.
export function createPrescriptionAssembly({mode,createInterconnection,interconnectionDeps,profile,speedModel,distance,range,controller}={}){
 if(mode!=='simulation'||![createInterconnection,profile,speedModel,distance,controller].every(x=>typeof x==='function')||!range?.bandOf)throw Error('Simulation et moteurs historiques requis');
 const bridge=createRegulationBridge(range);
 const a=createInterconnection({...interconnectionDeps,mode,bridge,voiceDeps:{...interconnectionDeps.voiceDeps,regulationPolicy:bridge.policy}});
 let clockSeconds=0,regEpoch=0,gear=null,delivery=null,revokedGear=null;
 const newReg=()=>controller(()=>{},()=>clockSeconds);
 const grid=range.grid; // historical demonstration, NOT approved for personal use
 let route=null,anchor=null,lastFix=null,grade=null,reg=newReg(),lastSecond=null,lastFrameAt=null,lastCad=null,last=null,qualified=null,usedFix=null,consumedSecond=null,origin=null,rev=null;
 const reset=()=>{revokedGear=null;regEpoch++;reg=newReg();lastSecond=null;lastFrameAt=null;lastCad=null;last=null;};
 const clear=()=>{anchor=null;lastFix=null;grade=null;reset();};
 function build(points){
  if(!Array.isArray(points)||points.length<2||points.length>10000||points.some(p=>!p||!Number.isFinite(p.latitude)||!Number.isFinite(p.longitude)||Math.abs(p.latitude)>80||Math.abs(p.longitude)>180||!(p.ele===null||Number.isFinite(p.ele)&&p.ele>=-500&&p.ele<=9000)))throw Error('Profil fictif invalide');
  const pts=points.map(p=>({lat:p.latitude,lon:p.longitude,ele:p.ele}));
  const meters=pts.slice(1).reduce((s,p,i)=>s+distance(pts[i],p),0);
  if(!Number.isFinite(meters)||meters<=0||meters>220000)throw Error('Distance hors domaine du prototype');
  const p=profile({pts,km:meters/1000},speedModel([],{now:0}),{minKm:5,maxKm:200,minD:0,maxD:6000,minutes:90,speed:22},0);
  const segments=[];for(const s of p.segments){const v={start:s.kmStart*1000,end:s.kmEnd*1000,grade:s.grade};const prev=segments.at(-1);if(prev&&prev.grade!==null&&v.grade!==null&&Math.abs(prev.grade-v.grade)<1e-8&&range.bandOf(prev.grade)===range.bandOf(v.grade))prev.end=v.end;else segments.push(v);}
  return {parts:[pts.map(p=>({latitude:p.lat,longitude:p.lon}))],segments,meters};
 }
 function update(sample=false){
  let s=a.snapshot;if(!s)return null;
  clockSeconds=s.elapsedSeconds;
  if(s.lifecycle!=='active')gear=null;
  const g=s.gps,c=s.ble.sources.cadence,m=s.route.match;
  const good=s.lifecycle==='active'&&s.route.certain&&route&&rev===s.route.revision&&g.position&&m?.part===1;
  if(!good){clear();}else{
   const fix=JSON.stringify([g.generation,g.eventId,g.sourceAt]);
   if(fix!==lastFix){
    const p=m.progress,u=g.position.accuracy+(m.distance??0)+1; // experimental guard in metres
    const forward=anchor&&anchor.generation===g.generation&&g.sourceAt>anchor.at&&g.sourceAt-anchor.at<=2000&&p-anchor.p>u+anchor.u;
    const seg=route.segments.find(x=>p-u>=x.start&&p+u<=x.end);
    const newGrade=forward&&seg&&range.bandOf(seg.grade)!==null?seg.grade:null;
    if(newGrade===null||grade!==null&&range.bandOf(grade)!==range.bandOf(newGrade))reset();
    grade=newGrade;anchor={p,u,at:g.sourceAt,generation:g.generation};lastFix=fix;
   }
  }
  // Positive BLE cadence alone can also occur while stationary. Require fresh estimated displacement.
  const moving=good&&Number.isFinite(g.speed)&&g.speed>=5&&Number.isFinite(c.value)&&c.value>0;
  const gradeFresh=!!(good&&grade!==null&&s.at-g.sourceAt<=1000);
  const valid=!!(gradeFresh&&moving&&s.context.safe&&s.at-c.sourceAt<=1000);
  const h=s.ble.sources.heart;const gearFresh=!!(gear&&s.at-gear.at<=1000&&h.value!==null&&s.at-h.sourceAt<=1000);
  const epBefore=reg.episode;
  if(epBefore?.gearAllowed&&(!gearFresh||!gear.safe||gear.phase!=='stable'||gear.fatigue!=='faible'||!gear.shiftPossible||h.value>=gear.effortCeiling-5))revokedGear=epBefore.id;
  const usableGear=gearFresh&&!(epBefore&&revokedGear===epBefore.id);
  if(!valid&&(sample||!good||grade===null||c.value===null||!s.context.safe))reset();
  let proposal=null;
  if(sample&&valid){
   const sec=Math.floor((s.at-origin)/1000),cad=JSON.stringify([c.generation,c.eventId,c.sourceAt]);
   if(sec>0&&sec!==consumedSecond){
    if(lastSecond!==null&&(sec!==lastSecond+1||cad===lastCad))reset();
    // Same event must not be used in a fresh frame, including after resetting the engine.
    if(cad===qualified||lastFix===usedFix)reset();
    else{
     last=reg.tick({t:sec,slope:grade,gps:true,cadence:c.value,cadFresh:true,motion:'pedalage',safe:true,heart:gearFresh?h.value:null,heartFresh:gearFresh,speed:g.speed,gearContext:usableGear?{...gear,fresh:true}:null,externalHydration:true},grid,'SIM6R-DEMO-1');
     lastSecond=sec;lastFrameAt=s.at;consumedSecond=sec;lastCad=cad;qualified=cad;usedFix=lastFix;proposal=last.candidate;
    }
   }
  }
  const ep=reg.episode;
  bridge.set(valid&&last?{at:lastFrameAt,rev,gpsGen:g.generation,cadGen:c.generation,last,epoch:regEpoch,serial:regEpoch*100000+(ep?.id??0)+1,episode:ep,pending:reg.snapshot().pending,gear:ep&&revokedGear===ep.id?null:gear}:null);
  a.step(s.at);
  if(sample&&valid&&last){for(const q of reg.snapshot().pending){if(!['cadence','braquet','confirmation'].includes(q.type))continue;a.offerCorrection(s.at,{type:q.type,text:q.text,regKey:q.key,regEpoch,regEpisode:q.episode??null,regT:q.t});}}
  s=a.snapshot;
  const visible=valid&&lastFrameAt!==null&&s.at-lastFrameAt<=1000;
  return Object.freeze({...s,prescription:Object.freeze({mode:'simulation',activated:false,grade:gradeFresh?grade:null,gradeOrigin:gradeFresh?'historical-route-profile-estimate':null,motion: moving?'pedalage-estime':'inconnu',range:visible&&last?.range?Object.freeze([...last.range]):null,band:visible?last?.band??null:null,mean:visible?last?.mean??null:null,proposal:valid&&proposal?Object.freeze({...proposal}):null,gridVersion:'SIM6R-DEMO-1',personalApproved:false,voiceConnected:true,gearEnabled:!!(valid&&gearFresh&&s.functions.gearCorrection),confirmationEnabled:true})});
 }
 let snapshot=null;
 const wrap=(name)=>(...args)=>{const v=a[name](...args);snapshot=update(false);return v;};
 return Object.freeze({start(t,patch){a.start(t,patch);origin=t;snapshot=update();return snapshot;},
 setProfile(t,input){if(input?.mode!=='simulation'||input.origin!=='fixture-profile')throw Error('Profil fictif requis');const next=build(input.points);const id=a.setRoute(t,next.parts);route=next;rev=id;clear();snapshot=update();return id;},
 setRoute(t,parts){const id=a.setRoute(t,parts);route=null;rev=null;clear();snapshot=update();return id;},
 ...Object.fromEntries(['configure','connectBle','connectGps','receiveBle','receiveGps','disconnectBle','disconnectGps','gpsFailure','offerNavigation','resume','stop'].map(k=>[k,wrap(k)])),
 setGearContext(t,x){
  if(x?.mode!=='simulation'||x.origin!=='fixture-gear-context'||typeof x.safe!=='boolean'||typeof x.shiftPossible!=='boolean'||!['stable','transition'].includes(x.phase)||!['faible','forte'].includes(x.fatigue)||!Number.isFinite(x.effortCeiling)||x.effortCeiling<80||x.effortCeiling>220)throw Error('Contexte braquet fictif explicite requis');
  a.step(t);if(a.snapshot.lifecycle!=='active')throw Error('Session inactive');gear={at:t,safe:x.safe,shiftPossible:x.shiftPossible,phase:x.phase,fatigue:x.fatigue,effortCeiling:x.effortCeiling};snapshot=update(false);return snapshot;
 },
 take(t){a.step(t);snapshot=update(false);const m=a.take(t);if(m&&['cadence','braquet','confirmation'].includes(m.type)){
  const r=reg.take();if(!r||r.type!==m.type||r.key!==m.regKey||r.t!==m.regT||r.text!==m.text||m.regEpoch!==regEpoch||!reg.start(r)){if(r)reg.finish(r,false);a.finish(t,m,'cancelled');snapshot=update(false);return null;}
  delivery={m,r,reg,epoch:regEpoch};
 }snapshot=update(false);return m;},
 finish(t,m,outcome){a.step(t);snapshot=update(false);const result=a.finish(t,m,outcome);if(result&&delivery?.m===m){delivery.reg.finish(delivery.r,result.completed&&delivery.epoch===regEpoch);delivery=null;}snapshot=update(false);return result;},
 step(t){a.step(t);snapshot=update(true);return snapshot;},get snapshot(){return snapshot;}});
}
