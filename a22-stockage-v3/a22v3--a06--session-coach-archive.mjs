// A05: only synthetic data. No storage, actual sensors, network or audio.
import {createReturnAssembly} from './a22v3--a06--return-assembly.mjs';
const fail=m=>{throw Error(m)}, copy=structuredClone;
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const number=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b?x:null;
const date=t=>new Date(t).toISOString().slice(0,10);
const ident=x=>typeof x==='string'&&/^fixture-[a-zA-Z0-9_-]{1,80}$/.test(x);
const uniqueKey=(s,at)=>JSON.stringify([s.generation,s.eventId,at]);
// Historical history.accumulator counts the first sample as one observed second.
// Normalize to intervals; load and performance already count intervals.
const normalize=s=>({...s,legacyObservedSeconds:s.observedSeconds,observedSeconds:s.observedSeconds-Number(s.samples>0)});
export function createSessionCoach({mode,assemblyOptions,history,performance,learning,load,volume,progression,profile}={}){
 if(mode!=='simulation'||assemblyOptions?.mode!==mode)fail('Simulation exclusivement');
 const sessions=[],ids=new Set();let active=null;
 function reconstruct(doc){
  if(!doc||Object.keys(doc).sort().join()!=='actualSeconds,createdAt,elapsedSeconds,frames,id,mode,plannedMinutes,rpe'||doc.mode!==mode||!ident(doc.id)||!int(doc.createdAt,0,4102444800000)||!int(doc.elapsedSeconds,0,86400)||!Array.isArray(doc.frames)||doc.frames.length>86400)fail('Archive de séance invalide');
  const h=history.accumulator(),p=performance.performanceAccumulator(),l=load.loadAccumulator();let speedFresh=0,speedHeld=0,last=null;
  for(const x of doc.frames){
   if(!x||Object.keys(x).sort().join()!=='cadence,epoch,grade,heart,notices,sampleAt,speed,speedKind'||!int(x.sampleAt,0,doc.elapsedSeconds*1000)||x.sampleAt%1000!==0||!int(x.epoch,1,86401)||!int(x.notices,0,10000)||[ [x.cadence,0,220],[x.heart,1,250],[x.grade,-25,25],[x.speed,0,90] ].some(([v,a,b])=>v!==null&&number(v,a,b)===null)||!(x.speed===null?x.speedKind===null:['fresh','held'].includes(x.speedKind))||x.speedKind==='held'&&!speedFresh)fail('Trame archivée invalide');
   if(last&&(x.sampleAt<=last.sampleAt||x.epoch<last.epoch||x.epoch===last.epoch&&x.sampleAt-last.sampleAt!==1000))fail('Ordre des trames invalide');
   const f={mode,trace:{sampleAt:x.sampleAt,epoch:x.epoch},cadence:x.cadence,heart:x.heart,grade:x.grade,coachContext:{speed:x.speed}};
   h.push(f,x.notices);p.push(f);l.push(f);speedFresh+=Number(x.speedKind==='fresh');speedHeld+=Number(x.speedKind==='held');last=x;
  }
  const summary=normalize(h.summary()),observed=summary.observedSeconds,{actualSeconds,plannedMinutes,rpe,id,createdAt}=doc;
  if(actualSeconds!==null&&!int(actualSeconds,Math.max(1,observed),doc.elapsedSeconds)||plannedMinutes!==null&&!int(plannedMinutes,1,1440)||rpe!==null&&!int(rpe,0,10))fail('Clôture archivée incohérente');
  const perf=p.summary(),charge=l.summary();
  if(observed!==Math.max(0,summary.samples-1-summary.gaps)||perf.acceptedSeconds>observed||charge.seconds!==observed||speedFresh+speedHeld!==summary.all.speed.n)fail('Incohérence de rejeu');
  return {row:{mode,id,createdAt,...summary,performance:perf,load:charge,speedFresh,speedHeld,actualSeconds,plannedMinutes,rpe,analysisOrigin:'synthetic-qualified-frames',confirmed:actualSeconds!==null,activated:false},raw:{...h.raw(),observedSeconds:observed},archive:copy(doc)};
 }
 function restoreClosed(docs){if(active||sessions.length||!Array.isArray(docs)||docs.length>3000)fail('Restauration uniquement dans un coach vide');const next=docs.map(reconstruct);if(new Set(next.map(x=>x.row.id)).size!==next.length)fail('Séance dupliquée');for(const x of next){sessions.push(x);ids.add(x.row.id)}return analysis();}
 function archives(){if(active)fail('Séance active non archivable');return copy(sessions.map(x=>x.archive));}
 function open(meta,t=0,patch={}){
  if(active)fail('Séance précédente non clôturée');
  if(meta?.mode!==mode||!ident(meta.id)||ids.has(meta.id)||!int(meta.createdAt,0,4102444800000)||!int(t,0,Number.MAX_SAFE_INTEGER-86400000)||sessions.length>=3000)fail('Identité fictive invalide');
  const {id,createdAt}=meta;
  const a=createReturnAssembly(assemblyOptions),h=history.accumulator(),p=performance.performanceAccumulator(),l=load.loadAccumulator();
  a.start(t,patch);ids.add(id);let count=0,lastAt=null,epoch=0,broken=true,lastRevision=null,notices=0,used={},speedFresh=0,speedHeld=0,lastSpeed=null;const frames=[];
  function record(s){
   if(s.lifecycle!=='active'||!s.functions.record){broken=true;return;}
   const dt=s.at-t;if(!int(dt,0,86400000)||dt%1000!==0||lastAt===dt)return;
   if(count>=86400)fail('Plafond de mesures atteint');
   if(broken||lastAt===null||dt-lastAt!==1000||lastRevision!==s.route.revision){epoch++;broken=false;}
   function distinct(kind,obj,at,value,lo,hi){const v=number(value,lo,hi);if(v===null||!Number.isFinite(at)||at>s.at||s.at-at>1000||obj.generation===null||obj.eventId===null)return null;const k=uniqueKey(obj,at);if(used[kind]===k)return null;used[kind]=k;return v;}
   const c=s.ble.sources.cadence,b=s.ble.sources.heart,g=s.gps;
   const cadence=distinct('cadence',c,c.sourceAt,c.value,0,220),heart=distinct('heart',b,b.sourceAt,b.value,1,250);
   // A motion estimate is valid for <5s by the historical gateway. It is not a new
   // independent speed observation every second. Require a distinct fresh GPS fix
   // for each time bin; label reused estimates separately and never extrapolate.
   const speed=g.speedOrigin==='estimated-motion-C732'&&Number.isFinite(g.speedAt)&&g.speedAt<=s.at&&s.at-g.speedAt<5000?distinct('speedFix',g,g.sourceAt,g.speed,0,90):null;
   let speedKind=null;if(speed!==null){const key=JSON.stringify([g.generation,g.speedAt]);if(lastSpeed===key){speedHeld++;speedKind="held";}else{speedFresh++;lastSpeed=key;speedKind="fresh";}}
   const grade=s.route.certain&&s.prescription.gradeOrigin==='historical-route-profile-estimate'?distinct('grade',g,g.sourceAt,s.prescription.grade,-25,25):null;
   const f={mode,trace:{sampleAt:dt,epoch},cadence,heart,grade,coachContext:{speed}};
   h.push(f,notices);p.push(f);l.push(f);frames.push({sampleAt:dt,epoch,cadence,heart,grade,speed,speedKind,notices});notices=0;count++;lastAt=dt;lastRevision=s.route.revision;
  }
  function time(at){if(!int(at,t,t+86400000))fail('Horloge de séance hors domaine');}
  const wrap=k=>(at,...args)=>{time(at);const v=a[k](at,...args);if(a.snapshot.lifecycle!=='active'||k==='resume'||k==='setRoute'||k==='setGuidedProfile'||k==='setProfile')broken=true;return v;};
  const facade=Object.freeze({...Object.fromEntries(['configure','setRoute','setProfile','setGuidedProfile','connectBle','connectGps','receiveBle','receiveGps','disconnectBle','disconnectGps','gpsFailure','setGearContext','take','resume','stop'].map(k=>[k,wrap(k)])),
   finish(at,m,outcome){time(at);const v=a.finish(at,m,outcome);if(v?.completed)notices++;if(a.snapshot.lifecycle!=='active')broken=true;return v;},
   step(at){time(at);const s=a.step(at);record(s);return s;},get snapshot(){return a.snapshot;},get trace(){return copy({samples:count,history:normalize(h.summary()),performance:p.summary(),load:l.summary(),speedFresh,speedHeld});}});
  active={a,facade,id,createdAt,t,h,p,l,frames};return facade;
 }
 function close({mode:source,actualSeconds=null,rpe=null,plannedMinutes=null}={}){
  if(source!==mode||!active||active.a.snapshot.lifecycle!=='stopped')fail('Arrêt explicite requis');
  const {a,facade,id,createdAt,t,h,p,l}=active,summary=normalize(h.summary()),observed=summary.observedSeconds;
  if(actualSeconds!==null&&(!int(actualSeconds,1,86400)||actualSeconds<observed||actualSeconds>Math.floor((a.snapshot.at-t)/1000)))fail('Durée réalisée incohérente');
  if(rpe!==null&&!int(rpe,0,10)||plannedMinutes!==null&&!int(plannedMinutes,1,1440))fail('Ressenti ou durée prévue invalide');
  // Une séance terminée n'est pas forcément réalisée, et une durée inconnue n'est pas zéro.
  const perf=p.summary(),charge=l.summary();
  const row={mode,id,createdAt,...summary,performance:perf,load:charge,speedFresh:facade.trace.speedFresh,speedHeld:facade.trace.speedHeld,actualSeconds,plannedMinutes,rpe,analysisOrigin:'synthetic-qualified-frames',confirmed:actualSeconds!==null,activated:false};
  if(observed!==Math.max(0,summary.samples-1-summary.gaps)||perf.acceptedSeconds>observed||charge.seconds!==observed||row.speedFresh+row.speedHeld!==summary.all.speed.n)fail('Incohérence des intervalles');
  const archive={mode,id,createdAt,elapsedSeconds:Math.floor((a.snapshot.at-t)/1000),actualSeconds,plannedMinutes,rpe,frames:active.frames};
  const rebuilt=reconstruct(archive);if(JSON.stringify(rebuilt.row)!==JSON.stringify(row))fail("Rejeu différent");sessions.push(rebuilt);active=null;return copy(row);
 }
 function analysis(selected=sessions){const rows=selected.map(x=>x.row).sort((a,b)=>a.createdAt-b.createdAt||a.id.localeCompare(b.id));return copy({mode,sessions:rows,total:history.combine(selected.map(x=>x.raw)),learning:learning.learning(rows),evidence:performance.cadenceEvidence(rows),comparison:rows.length>=2?performance.matchedComparison(rows.at(-2),rows.at(-1)):[],activated:false,gridChangeAllowed:false,method:'VAM estimée sur profil et vitesse ; observations descriptives, pas de causalité.'});}
 function plan({input,completeWeeks,missed=[],options,returnConfirmed=false,profileDoc=null}={}){
  if(active||input?.mode!==mode||!Array.isArray(completeWeeks)||!Array.isArray(missed)||!options)fail('Contexte fictif explicite, sans séance active, requis');
  const cutoff=Date.parse(input.week+'T00:00:00Z');if(!Number.isFinite(cutoff))fail('Semaine invalide');
  if(completeWeeks.some(w=>typeof w!=='string'||Date.parse(w+'T00:00:00Z')>=cutoff))fail('Semaine non close');
  const selected=sessions.filter(x=>x.row.createdAt<cutoff),rows=selected.map(({row:s})=>({id:s.id,date:date(s.createdAt),status:s.confirmed?'done':'unknown',plannedMinutes:s.plannedMinutes,actualSeconds:s.actualSeconds,distanceMeters:null,gainMeters:null,load:s.confirmed&&s.actualSeconds===s.observedSeconds&&s.load.seconds===s.actualSeconds?s.load:null,rpe:s.confirmed?s.rpe:null}));
  for(const m of missed){if(m?.mode!==mode||!ident(m.id)||ids.has(m.id)||typeof m.date!=='string'||Date.parse(m.date+'T00:00:00Z')>=cutoff||!int(m.plannedMinutes,1,1440))fail('Séance manquée fictive invalide');rows.push({id:m.id,date:m.date,status:'missed',plannedMinutes:m.plannedMinutes,actualSeconds:null,distanceMeters:null,gainMeters:null,load:null,rpe:null});}
  const ledger={mode,week:input.week,entries:rows,completeWeeks:copy(completeWeeks)};
  const report=analysis(selected.filter(x=>x.row.confirmed));
  // Historical learning and progression are separate contracts. Candidate is informational only.
  const adaptive=load.loadAdaptive(input,ledger,report);
  const result=progression.progression(input,ledger,options,returnConfirmed);
  return copy({mode,ledger,adaptive,progression:result,profileAsOf:profileDoc===null?null:profile.profileAt(profileDoc,input.week),profileAppliedToLoad:false,activated:false,gridChangeAllowed:false,method:'Indice de charge historique sur profil fictif 60–180. Aucune prescription réelle ni grille activée.'});
 }
 return Object.freeze({open,close,archives,restoreClosed,analysis:()=>analysis(),plan,get active(){return active?.facade??null;}});
}
