// A03: historical road candidates + qualified C74 progress. Simulation only.
export function createNavigationPolicy({model,planMap,coverage,combine,analyzeJunctions,junctionAlert,direction}={}){
 if(![model,planMap,coverage,combine,analyzeJunctions,junctionAlert,direction].every(f=>typeof f==='function'))throw Error('Moteurs routiers historiques requis');
 let prepared=null,revision=null,anchor=null,lastFix=null,forward=false,latest=null,hold=false;
 const clear=()=>{anchor=null;lastFix=null;forward=false;latest=null;hold=false;};
 function prepare(input){
  if(input?.mode!=='simulation'||input.origin!=='fixture-local-road-map'||!Array.isArray(input.points)||!Array.isArray(input.records))throw Error('Carte et tracé fictifs requis');
  const item={type:'trace',segments:[input.points.map(p=>({lat:p.latitude,lon:p.longitude,ele:p.ele}))]};
  const m=model(item),plan=planMap(item,input.radius??1000),c=coverage(plan,input.records);
  if(!c.readyForSimulation||c.invalid)throw Error('Couverture locale insuffisante');
  const merged=combine(input.records.filter(r=>plan.zones.some(z=>z.id===r.zoneId)));
  // Historical maneuver analyzer does not resolve turn restrictions. Fail closed for this pilot.
  const blocked=merged.raw.elements.some(e=>e.type==='relation'&&String(e.tags?.type??'').startsWith('restriction')||e.type==='node'&&(e.tags?.barrier||['no','private','dismount'].some(v=>[e.tags?.access,e.tags?.bicycle,e.tags?.vehicle].includes(v))));
  const raw={elements:merged.raw.elements.map(e=>e.type==='way'?{...e,geometry:e.nodes.map(id=>{const n=merged.nodes.get(id);return {lat:n.lat,lon:n.lon};})}:e)};
  // Whole-map refusal is deliberate: no unsafe pruning of adjacent arms or restrictions.
  const risky=raw.elements.some(e=>e.type==='way'&&e.tags?.highway&&direction(e.tags)===null);
  const junctions=blocked||risky?{state:'restrictions_ou_voies_non_qualifiees',events:[]}:analyzeJunctions(m,raw);
  return {junctions,meters:m.km*1000};
 }
 function arm(p,rev){prepared=p;revision=rev;clear();}
 function evaluate(s){
  const g=s.gps,m=s.route.match;
  const good=prepared&&s.route.revision===revision&&s.lifecycle==='active'&&s.context.safe&&s.context.localMap&&s.route.certain&&g.position&&m?.part===1&&Number.isFinite(g.speed)&&g.speed>=5&&s.at-g.sourceAt<=1000&&Number.isFinite(m.progress)&&Number.isFinite(m.remaining)&&Math.abs(m.progress+m.remaining-prepared.meters)<=5;
  if(!good){clear();return null;}
  const key=JSON.stringify([g.generation,g.eventId,g.sourceAt]);const p=m.progress,u=g.position.accuracy+(m.distance??0)+1;
  if(key!==lastFix){forward=!!(anchor&&anchor.generation===g.generation&&g.sourceAt>anchor.at&&g.sourceAt-anchor.at<=2000&&p-anchor.p>u+anchor.u);anchor={p,u,at:g.sourceAt,generation:g.generation};lastFix=key;}
  hold=prepared.junctions.events.some(e=>p+u>=e.km*1000-150&&p-u<=(e.endKm??e.km)*1000+30);
  if(!forward){latest=null;return null;}
  const event=prepared.junctions.events.find(e=>e.km*1000>=p-u);
  if(!event){latest=null;return null;}
  const d=event.km*1000-p;
  // Uncertainty must fit entirely inside the historical 150 m / 25 m windows.
  if(d-u<0||d+u>150||d-u<=25&&d+u>25){latest=null;return null;}
  const alert=junctionAlert(prepared.junctions,{etat:'roule',km:p/1000},new Set());
  if(!alert||!alert.id.startsWith(event.id+'-')){latest=null;return null;}
  latest=Object.freeze({type:'navigation',eventId:alert.id,text:alert.text,routeRevision:revision,distanceM:d,stage:d+u<=25?'imminente':'approche',origin:'C45-local-road-nodes-simulation'});return latest;
 }
 function policy(m,s,playing){const n=s.navigationCandidate;return !!(n&&n.origin==='C45-local-road-nodes-simulation'&&m.eventId===n.eventId&&m.routeRevision===n.routeRevision&&Math.abs(m.distanceM-n.distanceM)<=25&&(playing||s.t-m.t<=3));}
 return {prepare,arm,evaluate,policy,get status(){return {prepared:!!prepared,revision,state:prepared?.junctions.state??'absent',candidates:prepared?.junctions.events.length??0,hold,latest};}};
}
