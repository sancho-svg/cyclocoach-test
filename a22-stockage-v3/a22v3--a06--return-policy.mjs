import {createNavigationPolicy} from './a22v3--a06--navigation-policy.mjs';
// A04 — no network, physical devices, persistence or real navigation. Historical C453 no-shortcut contract.
export function createReturnPolicy(deps){
 const {model,planMap,coverage,combine,direction,xy,ll,at,graph,localReturn,startReturn,createMatcher}=deps;
 if(![model,planMap,coverage,combine,direction,xy,ll,at,graph,localReturn,startReturn,createMatcher].every(f=>typeof f==='function'))throw Error('Dépendances historiques requises');
 const original=createNavigationPolicy(deps), connector=createNavigationPolicy(deps);
 let prepared=null,revision=null,anchor=null,lastFix=null,gen=null,state='trace',episode=0,route=null,matcher=null,match=null,notice=null,latest=null,reason=null,attempts=0,lastAttempt=-Infinity,returnCount=0,hold=false,available=false;
 const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 function prepare(input){
  input=structuredClone(input); // isolate prepared map and trace from later fixture mutation
  const o=original.prepare(input);const item={type:'trace',segments:[input.points.map(p=>({lat:p.latitude,lon:p.longitude,ele:p.ele}))]};
  const m=model(item),plan=planMap(item,input.radius??1000),c=coverage(plan,input.records);if(!c.readyForSimulation)throw Error('Carte incomplète');
  const merged=combine(input.records.filter(r=>plan.zones.some(z=>z.id===r.zoneId)));
  const raw={elements:merged.raw.elements.map(e=>e.type==='way'?{...e,geometry:e.nodes.map(id=>{const n=merged.nodes.get(id);return {lat:n.lat,lon:n.lon};})}:e)};
  // Refuse an entire map containing turn restrictions/barriers; avoid inventing a bypass.
  const risky=raw.elements.some(e=>e.type==='relation'&&String(e.tags?.type??'').startsWith('restriction')||e.type==='node'&&(e.tags?.barrier||['no','private','dismount','destination'].some(v=>[e.tags?.access,e.tags?.bicycle,e.tags?.vehicle].includes(v))||Object.keys(e.tags??{}).some(k=>k.includes('conditional'))));
  let g=null;try{if(!risky)g=graph(m,raw);}catch{}
  return {o,m,raw,g,risky,zones:plan.zones};
 }
 function arm(p,rev){prepared=p;revision=rev;original.arm(p.o,rev);anchor=null;lastFix=null;gen=null;state='trace';episode=0;route=null;matcher=null;match=null;notice=null;latest=null;reason=null;attempts=0;lastAttempt=-Infinity;returnCount=0;hold=false;available=false;}
 function candidate(kind,t){const texts={off:'Hors parcours.',calculated:'Raccordement calculé.',recovered:'Parcours retrouvé.'};notice={type:'navigation',eventId:`raccord-${episode}-${kind}-${attempts}`,text:texts[kind],routeRevision:revision,distanceM:0,stage:'imminente',origin:'C453-local-return-simulation',at:t};}
 function clearConnector(){route=null;matcher=null;match=null;returnCount=0;}
 function calculate(s){
  attempts++;lastAttempt=s.at;clearConnector();const {m,raw,g}=prepared;
  if(!g||!anchor||s.gps.position.accuracy>3){reason='Carte, départ ou ancrage insuffisant';return;}
  try{
   const fix=xy(m,{lat:s.gps.position.latitude,lon:s.gps.position.longitude});
   const active=new Set(g.edges.flatMap(e=>[e.a,e.b]));const nodes=[...active].filter(id=>dist(g.nodes.get(id),fix)<=s.gps.position.accuracy+1);
   if(nodes.length!==1||dist(g.nodes.get(nodes[0]),fix)>1)throw Error('Départ routier non jointif ou ambigu');
   const startXY=g.nodes.get(nodes[0]);
   // A nearby parallel edge without a shared start node is not a qualified snap.
   const gap=(p,a,b)=>{const x=b[0]-a[0],y=b[1]-a[1],d=x*x+y*y,u=d?Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/d)):0;return dist(p,[a[0]+u*x,a[1]+u*y]);};
   if(g.edges.some(e=>e.a!==nodes[0]&&e.b!==nodes[0]&&gap(fix,g.nodes.get(e.a),g.nodes.get(e.b))<=s.gps.position.accuracy+1))throw Error('Voie parallèle ou croisement ambigu');
   const km=anchor.progress/1000;const targetXY=at(m,km);
   const scenario={startXY,targetXY,anchorKm:km,targetKm:km};const r=localReturn(m,scenario,raw);
   if(r.unknownSurfaceMetres!==0)throw Error('Revêtement inconnu');
   // Conservative coverage: each linear segment must be contained in one prepared rectangular zone.
   const inZone=(p,b)=>p.lat>=b[0]&&p.lat<=b[2]&&p.lon>=b[1]&&p.lon<=b[3];
   if(r.points.slice(1).some((p,i)=>!prepared.zones.some(z=>inZone(ll(m,p),z.bbox)&&inZone(ll(m,r.points[i]),z.bbox))))throw Error('Raccordement hors zone préparée');
   const result=startReturn({m,raw},{mode:'off',km,off:scenario,seen:new Set()},r);
   // C453 exact return point; no change of original trace, no artificial GPS movement.
   const points=r.points.filter((p,i,a)=>i===0||dist(p,a[i-1])>1e-6).map(p=>{const q=ll(m,p);return {latitude:q.lat,longitude:q.lon};});
   matcher=createMatcher([points]);connector.arm({junctions:result.returnPath.junctions,meters:result.returnPath.length},revision);
   route=Object.freeze({points:Object.freeze(points.map(Object.freeze)),meters:result.returnPath.length,targetProgress:anchor.progress,origin:'C453-localReturn',unknownSurfaceMetres:0});
   state='return';reason=null;candidate('calculated',s.at);
  }catch(e){reason=String(e.message??e);state='off';}
 }
 function evaluate(s){
  const g=s.gps,m=s.route.match;latest=null;hold=false;available=false;
  if(!prepared||s.route.revision!==revision||s.lifecycle!=='active'){if(state!=='trace'){state='blocked';clearConnector();notice=null;}return null;}
  const qualified=!!(s.context.safe&&s.context.localMap&&g.position&&s.at-g.sourceAt<=1000);
  if(!qualified){if(!s.context.localMap&&state==='return'){clearConnector();state='off';reason='Carte locale indisponible';}notice=null;returnCount=0;match=null;matcher?.reset();original.evaluate({...s,route:{...s.route,certain:false}});connector.evaluate({...s,route:{...s.route,certain:false}});return null;}
  if(gen!==null&&gen!==g.generation){notice=null;returnCount=0;match=null;matcher?.reset();if(state!=='trace'){clearConnector();state='off';lastAttempt=-Infinity;}else anchor=null;}
  gen=g.generation;const key=JSON.stringify([g.generation,g.eventId,g.sourceAt]);const fresh=key!==lastFix;lastFix=key;
  available=!!(prepared.g&&anchor);
  if(state==='trace'){
   if(fresh&&s.route.certain&&m?.part===1&&Number.isFinite(m.progress))anchor={progress:m.progress};
   available=!!(prepared.g&&anchor);
   if(fresh&&m?.status==='écart persistant simulé'){state='off';episode++;attempts=0;lastAttempt=-Infinity;returnCount=0;reason=anchor?null:'Aucun ancrage fiable';candidate('off',s.at);original.evaluate({...s,route:{...s.route,certain:false}});}
   else{latest=original.evaluate(s);hold=original.status.hold;return latest;}
  }else if(state!=='blocked'&&state!=='recovered'&&fresh){
   if(notice&&s.at-notice.at>3000)notice=null;
   // Two distinct consecutive positions near the original anchor, not just completion of a simulated distance.
   const near=anchor&&s.route.certain&&m?.part===1&&Math.abs(m.progress-anchor.progress)+g.position.accuracy<=10&&m.distance+g.position.accuracy<=10;
   returnCount=near?returnCount+1:0;
   if(returnCount>=2){state='recovered';clearConnector();reason=null;candidate('recovered',s.at);}
   else if(state==='return'&&matcher){match=matcher.push({...g.position,timestamp:g.sourceAt},s.at);if(match.status==='écart persistant simulé'){clearConnector();state='off';notice=null;reason='Écart du raccordement';}}
   else if(state==='off'&&!near&&m?.status==='écart persistant simulé'&&anchor&&attempts<20&&s.at-lastAttempt>=5000){calculate(s);}
  }
  if(state==='recovered'&&(!s.route.certain||!anchor)){state='off';notice=null;returnCount=0;reason='Retour non confirmé durablement';}
  if(notice&&s.at-notice.at<=3000){latest=notice;return latest;}
  if(state==='recovered'){state='trace';notice=null;latest=original.evaluate(s);hold=original.status.hold;return latest;}
  if(state==='return'&&match){const c=connector.evaluate({...s,route:{...s.route,certain:match.status==='proche du tracé',match}});hold=connector.status.hold;latest=c;return c;}
  return null;
 }
 function policy(m,s,playing){const n=s.navigationCandidate;if(n?.origin==='C453-local-return-simulation')return m.eventId===n.eventId&&m.routeRevision===n.routeRevision&&(playing||s.t-m.t<=3);return (state==='return'?connector:original).policy(m,s,playing);}
 return {prepare,arm,evaluate,policy,get status(){return {...original.status,hold,latest,reroute:{state,available,suspendOriginal:state!=='trace',attempts,reason,anchorProgress:anchor?.progress??null,connector:route,connectorMatch:match,returnCount,networkRequests:0,originalModified:false}};}};
}
