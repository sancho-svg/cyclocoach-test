// C88 : banc déterministe, aucune interface matérielle, aucun stockage sportif.
export const MAX_MS=3600000, SAVE_MS=10000, VIEW_MS=1000;
export const SCENARIOS={normal:'Roulage fictif régulier',incidents:'Incidents et changements de visibilité',stable:'Mesures répétées et affichage stable'};
export function workload(minutes=5,scenario='normal'){
 if(!Number.isInteger(minutes)||minutes<1||minutes>60||!Object.hasOwn(SCENARIOS,scenario))throw Error('Scénario ou durée invalide');
 const end=minutes*60000, events=[{t:0,k:'start'}];
 const hiddenStart=20000,hiddenEnd=35000;
 for(let t=250;t<end;t+=250){
  if(scenario==='incidents'){
   if(t===10000)events.push({t,k:'status',v:'GPS absent'});
   if(t===13000)events.push({t,k:'status',v:'GPS disponible'});
   if(t===hiddenStart)events.push({t,k:'hide'});
   if(t===hiddenEnd)events.push({t,k:'resume'});
   if(t===42000)events.push({t,k:'status',v:'Cadence absente'});
   if(t===47000)events.push({t,k:'status',v:'Capteurs disponibles'});
   if(t===50000)events.push({t,k:'nav',v:'Virage fictif'});
   if(t>=hiddenStart&&t<hiddenEnd)continue;
  }
  // Mesures fictives entières : chaque événement est traité, même si affichage inchangé.
  const i=t/250, steady=scenario==='stable';
  events.push({t,k:'sample',v:[scenario==='incidents'&&t>=42000&&t<47000?null:steady?90:85+Math.floor(i/8)%11,steady?135:130+Math.floor(i/20)%12]});
  if(t%1000===0&&!(scenario==='incidents'&&t>=10000&&t<13000))events.push({t,k:'gps',v:steady?0:Math.floor(t/1000)});
  if(t%10000===0)events.push({t,k:'nav',v:'Instruction fictive '+t/10000});
 }
 events.push({t:end,k:'finish'});return events;
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function run(events,mode='optimized'){
 if(!['baseline','optimized'].includes(mode))throw Error('Mode invalide');
 let active=false,finished=false,lastT=-1,lastSave=0,lastView=-Infinity,previousView=null,dirty=false;
 let view={cad:null,hr:null,gps:null,status:'Prêt',nav:null};
 let totals={samples:0,cadMissing:0,gps:0,cadSum:0,hrSum:0,positionSum:0,hidden:0,resumes:0};
 const trace=[],critical=[],checkpoints=[],frames=[], metrics={events:0,calculations:0,viewChecks:0,renderRequests:0,saveRequests:0,backgroundWork:0,maxCheckpointGapMs:0,criticalRenders:0};
 function frame(t,force=false){metrics.viewChecks++; if(force||mode==='baseline'||!same(previousView,view)){previousView={...view};frames.push({t,...view});metrics.renderRequests++;if(force)metrics.criticalRenders++;}lastView=t;}
 function save(t,force=false){if(!dirty&&!force)return; if(active)metrics.maxCheckpointGapMs=Math.max(metrics.maxCheckpointGapMs,t-lastSave); checkpoints.push({t,active,finished,...totals,view:{...view}});metrics.saveRequests++;lastSave=t;dirty=false;}
 function flushBefore(t){if(!active||mode!=='optimized')return;while(dirty&&lastSave+SAVE_MS<t)save(lastSave+SAVE_MS);}
 for(const e of events){
  if(!Number.isInteger(e.t)||e.t<lastT||e.t<0||e.t>MAX_MS||finished)throw Error('Chronologie invalide');
  flushBefore(e.t);lastT=e.t;metrics.events++;
  if(e.k==='start'||e.k==='resume'){
   if(active||e.k==='start'&&trace.length||e.k==='resume'&&!totals.hidden)throw Error('Transition invalide');
   active=true;lastSave=e.t;view={cad:null,hr:null,gps:null,status:e.k==='start'?'Actif':'Reprise : mesures attendues',nav:null};if(e.k==='resume')totals.resumes++;
   trace.push(e);critical.push(e);frame(e.t,true);save(e.t,true);continue;
  }
  if(e.k==='finish'||e.k==='hide'){
   if(e.k==='hide'&&!active)throw Error('Transition invalide');
   if(e.k==='hide')totals.hidden++;else finished=true;
   if(active)metrics.maxCheckpointGapMs=Math.max(metrics.maxCheckpointGapMs,e.t-lastSave);
   active=false;view={cad:null,hr:null,gps:null,status:finished?'Terminé':'Suspendu',nav:null};trace.push(e);critical.push(e);frame(e.t,true);save(e.t,true);continue;
  }
  if(!active)throw Error('Donnée hors phase visible');
  if(e.k==='sample'){
   if(!Array.isArray(e.v)||e.v.length!==2||!(e.v[0]===null||Number.isFinite(e.v[0]))||!Number.isFinite(e.v[1]))throw Error('Mesure invalide');
   totals.samples++;if(e.v[0]===null)totals.cadMissing++;else totals.cadSum+=e.v[0];totals.hrSum+=e.v[1];view.cad=e.v[0];view.hr=e.v[1];metrics.calculations++;
  }else if(e.k==='gps'){
   if(!Number.isFinite(e.v))throw Error('Position invalide');totals.gps++;totals.positionSum+=e.v;view.gps=e.v;metrics.calculations++;
  }else if(e.k==='status'||e.k==='nav'){
   if(typeof e.v!=='string')throw Error('Événement invalide');if(e.k==='status'){
    view.status=e.v;if(e.v==='GPS absent')view.gps=null;if(e.v==='Cadence absente')view.cad=null;
   }else view.nav=e.v;critical.push(e);
  }else throw Error('Événement inconnu');
  trace.push(e);dirty=true;
  const force=e.k==='status'||e.k==='nav';
  if(force||mode==='baseline'||e.t-lastView>=VIEW_MS)frame(e.t,force);
  if(force||mode==='baseline'||e.t-lastSave>=SAVE_MS)save(e.t,force);
 }
 if(!finished)throw Error('Fin absente');
 const hiddenIntervals=[];let hiddenAt=null;for(const e of trace){if(e.k==='hide')hiddenAt=e.t;if(hiddenAt!==null&&(e.k==='resume'||e.k==='finish')){hiddenIntervals.push([hiddenAt,e.t]);hiddenAt=null;}}
 metrics.backgroundWork=[...frames,...checkpoints].filter(x=>hiddenIntervals.some(([a,b])=>x.t>a&&x.t<b)).length;
 return {totals,view,trace,critical,frames,checkpoints,metrics};
}
export function compare(minutes=5,scenario='normal'){
 const events=workload(minutes,scenario),a=run(events,'baseline'),b=run(events,'optimized');
 const invariants={trace:same(a.trace,b.trace),totals:same(a.totals,b.totals),critical:same(a.critical,b.critical),final:same(a.checkpoints.at(-1),b.checkpoints.at(-1)),criticalImmediate:b.critical.every(e=>b.frames.some(f=>f.t===e.t&&(e.k==='nav'?f.nav===e.v:e.k==='status'?f.status===e.v:true))),checkpointBound:b.metrics.maxCheckpointGapMs<=SAVE_MS,background:b.metrics.backgroundWork===0};
 return {minutes,scenario,baseline:a.metrics,optimized:b.metrics,invariants,passed:Object.values(invariants).every(Boolean),totals:b.totals};
}
