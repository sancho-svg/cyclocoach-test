// A08: pure, replayable synthetic register. No browser, network or real data.
const mode='simulation', copy=structuredClone, fail=m=>{throw Error(m)};
const exact=(x,keys)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join()===keys.slice().sort().join();
const pair=(a,b)=>JSON.stringify([a,b].sort());
const valid=(n)=>Number.isFinite(n)&&n>=0;
const metric=(value,sourceId,kind)=>valid(value)?{value,sourceId,kind}:{value:null,sourceId:null,kind:'missing'};
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
function unhex(s){if(typeof s!=='string'||s.length>32*1024*1024||s.length%2||!/^[a-f0-9]+$/.test(s))fail('FIT encodé invalide');const b=new Uint8Array(s.length/2);for(let i=0;i<b.length;i++)b[i]=parseInt(s.slice(i*2,i*2+2),16);return b.buffer;}
export function createConsolidated({mode:source,makeBridge,makeCoach,consolidate}={}){
 if(source!==mode||[makeBridge,makeCoach,consolidate].some(f=>typeof f!=='function'))fail('Simulation et moteurs requis');
 const blank=()=>({schema:1,mode,revision:0,events:[]});
 async function replay(d){
  if(!exact(d,['schema','mode','revision','events'])||d.schema!==1||d.mode!==mode||!Array.isArray(d.events)||d.events.length>1000||d.revision!==d.events.length)fail('Registre incompatible');
  if(JSON.stringify(d).length>40*1024*1024)fail('Plafond expérimental du registre');
  const bridge=makeBridge(),locals=new Map(),fits=new Map(),rejected=new Map();
  for(const [i,e] of d.events.entries()){
   if(!e||e.seq!==i+1)fail('Ordre des événements invalide');
   if(e.kind==='local'){
    if(!exact(e,['seq','kind','doc']))fail('Événement local invalide');
    const c=makeCoach();c.restoreClosed([e.doc]); // full A06 replay before A07 metadata
    bridge.putLocal(e.doc);locals.set(e.doc.id,copy(e.doc));
   }else if(e.kind==='fit'){
    if(!exact(e,['seq','kind','id','bytes']))fail('Événement FIT invalide');
    const r=await bridge.addFixture(unhex(e.bytes),{mode});if(r.status!=='added'||r.row.id!==e.id)fail('Identité FIT incohérente ou dupliquée');fits.set(e.id,r.row);
   }else{
    if(!exact(e,e.kind==='link'?['seq','kind','a','b','keep','reason']:['seq','kind','a','b','reason'])||typeof e.reason!=='string'||!e.reason.trim()||e.reason.length>300||e.a===e.b)fail('Décision invalide');
    const s=bridge.snapshot(),k=pair(e.a,e.b),candidate=s.candidates.some(p=>pair(p.a,p.b)===k),linked=s.links.some(p=>pair(p.a,p.b)===k);
    if(e.kind==='link'){
     if(rejected.has(k))fail('Réouvrir la candidature avant liaison');bridge.confirm({...e,confirmed:true,expectedRevision:s.revision});
    }else if(e.kind==='unlink'){bridge.unlink({...e,confirmed:true,expectedRevision:s.revision});}
    else if(e.kind==='reject'){if(!candidate||linked||rejected.has(k))fail('Candidature non rejetable');rejected.set(k,e.reason);}
    else if(e.kind==='reopen'){if(!rejected.has(k))fail('Candidature non rejetée');rejected.delete(k);}
    else fail('Événement inconnu');
   }
  }
  const s=bridge.snapshot();return {bridge,locals,fits,rejected,s};
 }
 async function transition(d,expected,action){
  const base=copy(d),a=copy(action);if(expected!==base.revision)fail('Révision périmée');const r=await replay(base);let e;
  if(a?.mode!==mode)fail('Action réelle interdite');
  if(a.kind==='local'){e={kind:'local',doc:a.doc};}
  else if(a.kind==='fit'){
   if(!(a.buffer instanceof ArrayBuffer)||a.buffer.byteLength>16*1024*1024)fail('FIT invalide');const added=await r.bridge.addFixture(a.buffer,{mode});if(added.status==='duplicate')return {status:'duplicate',document:base,id:added.id};e={kind:'fit',id:added.row.id,bytes:hex(a.buffer)};
  }else if(['link','unlink','reject','reopen'].includes(a.kind)){
   if(a.confirmed!==true)fail('Confirmation explicite requise');e={kind:a.kind,a:a.a,b:a.b,reason:a.reason};if(a.kind==='link')e.keep=a.keep;
  }else fail('Action inconnue');
  const next={...base,revision:base.revision+1,events:[...base.events,{...e,seq:base.revision+1}]};await replay(next);return {status:'added',document:next};
 }
 function project(r){const {s,fits,locals,rejected}=r;const all=new Map([...locals,...fits]);const used=new Set(),groups=[];
  const fitMetrics=f=>Object.fromEntries(['km','seconds','speed','hr','maxHr','cadence','power'].map(k=>[k,metric(f.report.summary[k],f.id,'FIT-summary')]));
  function localMetrics(l){return {seconds:metric(l.actualSeconds,l.id,'local-confirmed-duration'),km:metric(null,null,'missing')};}
  for(const link of s.links){const a=all.get(link.a),b=all.get(link.b);used.add(link.a);used.add(link.b);const f=[a,b].filter(x=>fits.has(x.id)),l=[a,b].find(x=>locals.has(x.id));let metrics,type,kind;
   if(f.length===2&&new Set(f.map(x=>x.type)).size===2&&f.some(x=>x.type==='indoor')&&f.some(x=>x.type==='virtual')){
    const c=consolidate(f[0],f[1],link);metrics=c.metrics;type=c.type;kind='historical-indoor-pair';
   }else if(l){const fit=f[0];metrics=fitMetrics(fit);metrics.seconds=link.keep===l.id?localMetrics(l).seconds:metrics.seconds;type=fit.type;kind='cross-source-descriptive';}
   else{const chosen=fits.get(link.keep);metrics=fitMetrics(chosen);type=chosen.type;kind='fit-representative';}
   groups.push({kind,type,originalIds:[link.a,link.b].sort(),representative:link.keep,metrics,localAnalysisId:l?.id??null,coachId:l&&link.keep===l.id&&l.actualSeconds!==null?l.id:null});
  }
  for(const [id,x] of all)if(!used.has(id)){const isLocal=locals.has(id);groups.push({kind:'single',type:isLocal?'unknown':x.type,originalIds:[id],representative:id,metrics:isLocal?localMetrics(x):fitMetrics(x),localAnalysisId:isLocal?id:null,coachId:isLocal&&x.actualSeconds!==null?id:null});}
  groups.sort((a,b)=>a.originalIds[0].localeCompare(b.originalIds[0]));
  const pending=s.pending.filter(p=>!rejected.has(pair(p.a,p.b)));const totals={};for(const k of ['seconds','km']){const values=groups.map(g=>g.metrics[k]?.value);const known=values.filter(valid);totals[k]={knownSum:known.length?known.reduce((a,b)=>a+b,0):null,knownCount:known.length,missingCount:groups.length-known.length,complete:known.length===groups.length};}
  return {mode,revision:s.rawCount,rawCount:s.rawCount,uniqueCount:pending.length?null:groups.length,provisionalCount:groups.length,pending,groups,totals,totalsProvisional:pending.length>0,coachReady:!pending.length&&groups.every(g=>g.coachId!==null),gridChangeAllowed:false,activated:false};
 }
 async function inspect(d){const base=copy(d),r=await replay(base),p=project(r);return {...p,revision:base.revision,links:r.s.links,rejections:[...r.rejected].map(([key,reason])=>({ids:JSON.parse(key),reason}))};}
 async function analyze(d,request=null){const base=copy(d),req=copy(request),r=await replay(base),p=project(r);const c=makeCoach();c.restoreClosed(p.groups.filter(g=>g.localAnalysisId!==null).map(g=>r.locals.get(g.localAnalysisId)));const a=c.analysis();const fitReports=[...r.fits.values()].map(x=>({id:x.id,report:copy(x.report)}));
  const reasons=[];if(p.pending.length)reasons.push('Rapprochements non résolus');if(p.groups.some(g=>g.coachId===null))reasons.push('Historique unique non intégralement compatible ou durée inconnue');
  return {projection:{...p,revision:base.revision},localAnalysis:{sessions:a.sessions,total:a.total,partial:!p.coachReady,learning:p.coachReady?a.learning:null,evidence:p.coachReady?a.evidence:null,comparison:p.coachReady?a.comparison:[]},fitReports,plan:req!==null&&p.coachReady?c.plan(req):null,blockedReasons:reasons,activated:false,gridChangeAllowed:false};
 }
 async function original(d,id){const r=await replay(copy(d));return r.bridge.original(id);}
 return Object.freeze({blank,transition,inspect,analyze,original});
}
