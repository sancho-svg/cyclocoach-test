// C3.2 — routage local expérimental, exclusivement en simulation.
import {xy} from './a22v3--historique--h6g3g6c45-reroute.mjs';
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const paved=new Set(['asphalt','paved','concrete','concrete:plates','paving_stones']);
const roads=new Set(['primary','secondary','tertiary','unclassified','residential','living_street','primary_link','secondary_link','tertiary_link']);
export function direction(t={}){
 if(!roads.has(t.highway)||t.construction||t.proposed||t.impassable==='yes'||t['smoothness']==='impassable'||(t.surface&&!paved.has(t.surface)))return null;
 if(Object.keys(t).some(k=>/^(access|vehicle|bicycle|oneway)(:.*)?:(conditional)$/.test(k)||/^(access|vehicle|bicycle):(forward|backward)$/.test(k)))return null;
 for(const k of ['access','vehicle','bicycle'])if(t[k]&&!['yes','permissive','designated','official'].includes(t[k]))return null;
 if(t.junction&&!['roundabout','circular'].includes(t.junction))return null;
 const o=t['oneway:bicycle']??t.oneway??(t.junction==='roundabout'?'yes':'no');
 if(['yes','1','true'].includes(o))return 1;if(o==='-1')return -1;if(['no','0','false'].includes(o))return 0;return null;
}
function projection(p,a,b){const x=b[0]-a[0],y=b[1]-a[1],d=x*x+y*y,t=d?Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/d)):0,q=[a[0]+t*x,a[1]+t*y];return {t,q,gap:dist(p,q)};}
export function graph(m,raw){
 if(!Array.isArray(raw?.elements)||raw.remark||raw.elements.length>40000)throw Error('Carte locale absente ou incomplète');
 const nodes=new Map(),edges=[],adj=new Map(),blocked=new Set(),blockedWays=new Set(),badNodes=new Set(),seenWays=new Set();let vertices=0,ways=0,rejected=0;
 // Toutes les restrictions présentes sont traitées prudemment : exclusion de la zone de manœuvre.
 for(const e of raw.elements){if(e?.type==='node'&&(e.tags?.barrier||['no','private'].includes(e.tags?.access)||['no','private','dismount'].includes(e.tags?.bicycle)))blocked.add(e.id);if(e?.type==='relation'&&e.tags?.type==='restriction')for(const v of e.members??[]){if(v.role==='via'&&v.type==='node')blocked.add(v.ref);if(v.role==='via'&&v.type==='way')blockedWays.add(v.ref);}}
 for(const w of raw.elements){if(w?.type!=='way')continue;const dir=direction(w.tags);if(dir===null||blockedWays.has(w.id)||!Number.isSafeInteger(w.id)||seenWays.has(w.id)||!Array.isArray(w.nodes)||!Array.isArray(w.geometry)||w.nodes.length!==w.geometry.length||w.nodes.length<2||!w.nodes.every(Number.isSafeInteger)){rejected++;continue;}
 seenWays.add(w.id);vertices+=w.nodes.length;if(vertices>250000)throw Error('Graphe trop volumineux');let pts;try{pts=w.geometry.map(p=>xy(m,p));}catch{rejected++;continue;}ways++;
 for(let i=0;i<pts.length;i++){const id=w.nodes[i],p=pts[i];if(nodes.has(id)&&dist(nodes.get(id),p)>1)badNodes.add(id);else if(!nodes.has(id))nodes.set(id,p);}
 for(let i=1;i<pts.length;i++){const a=w.nodes[i-1],b=w.nodes[i],len=dist(pts[i-1],pts[i]);if(a===b||len<.01||len>1500)continue;edges.push({a,b,len,dir,way:w.id,known:paved.has(w.tags.surface)});}}
 const add=(a,b,len,e)=>{if(!adj.has(a))adj.set(a,[]);adj.get(a).push({to:b,len,cost:len*(e.known?1:1.35),known:e.known});};
 const valid=edges.filter(e=>!blocked.has(e.a)&&!blocked.has(e.b)&&!badNodes.has(e.a)&&!badNodes.has(e.b));for(const e of valid){if(e.dir>=0)add(e.a,e.b,e.len,e);if(e.dir<=0)add(e.b,e.a,e.len,e);}
 if(!valid.length)throw Error('Aucun réseau routier exploitable');return {nodes,edges:valid,adj,ways,rejected};
}
class Heap{constructor(){this.a=[];}push(v){const a=this.a;a.push(v);let i=a.length-1;while(i){const p=(i-1)>>1;if(a[p][0]<=v[0])break;a[i]=a[p];i=p;}a[i]=v;}pop(){const a=this.a,top=a[0],v=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&a[j+1][0]<a[j][0])j++;if(a[j][0]>=v[0])break;a[i]=a[j];i=j;}a[i]=v;}return top;}get size(){return this.a.length;}}
export function localReturn(m,s,raw){
 if(!s||!Array.isArray(s.startXY)||!Array.isArray(s.targetXY)||!s.startXY.every(Number.isFinite)||!s.targetXY.every(Number.isFinite)||!(s.targetKm>=s.anchorKm))throw Error('Scénario invalide');
 const g=graph(m,raw),active=new Set(g.edges.flatMap(e=>[e.a,e.b]));let starts=[...active].map(id=>({id,gap:dist(g.nodes.get(id),s.startXY)})).filter(a=>a.gap<=1).sort((a,b)=>a.gap-b.gap);if(starts.length!==1)throw Error('Départ simulé absent ou ambigu dans le graphe');const start=starts[0];
 const candidates=g.edges.map(e=>({...projection(s.targetXY,g.nodes.get(e.a),g.nodes.get(e.b)),e})).filter(v=>v.gap<=25).sort((a,b)=>a.gap-b.gap);if(!candidates.length)throw Error('Point de reprise non raccordable localement');const best=candidates[0];
 // Ne pas sauter sur une voie parallèle ou un croisement sans nœud partagé.
 const close=candidates.filter(v=>v.gap<=best.gap+1);if(close.some(v=>dist(v.q,best.q)>2||(![best.e.a,best.e.b].some(n=>n===v.e.a||n===v.e.b))))throw Error('Point de reprise ambigu');
 const end=Symbol('arrivée'),addEnd=(id,len,e)=>{if(!g.adj.has(id))g.adj.set(id,[]);g.adj.get(id).push({to:end,len,cost:len*(e.known?1:1.35),known:e.known});};
 for(const {e,t,q} of close){if(dist(q,best.q)>.1)continue;if(e.dir>=0||t<1e-8)addEnd(e.a,e.len*t,e);if(e.dir<=0||t>1-1e-8)addEnd(e.b,e.len*(1-t),e);}
 const heap=new Heap(),cost=new Map([[start.id,0]]),prev=new Map();heap.push([0,start.id]);let visited=0;while(heap.size){const [c,u]=heap.pop();if(c!==cost.get(u))continue;if(++visited>250000)throw Error('Calcul local trop complexe');if(u===end)break;for(const e of g.adj.get(u)??[]){const d=c+e.cost;if(d>13500||d>=(cost.get(e.to)??Infinity))continue;cost.set(e.to,d);prev.set(e.to,{from:u,...e});heap.push([d,e.to]);}}
 if(!prev.has(end))throw Error('Aucun raccordement local disponible avec les contraintes connues');let v=end,length=0,unknown=0,points=[best.q];while(v!==start.id){const e=prev.get(v);length+=e.len;if(!e.known)unknown+=e.len;v=e.from;points.push(g.nodes.get(v));}points.reverse();if(length<30||length>10000)throw Error('Distance de raccordement hors limites du pilote');
 return {points,meters:Math.round(length),climb:null,startGap:start.gap,endGap:best.gap,targetKm:s.targetKm,anchorKm:s.anchorKm,unknownSurfaceMetres:Math.round(unknown),ways:g.ways,nodes:active.size,edges:g.edges.length,excludedWays:g.rejected,visited};
}
export function safeLocal(s,r,state,attempts,offline){return {mode:'simulation_uniquement',etat:state,source:'OpenStreetMap local · graphe orienté',tentatives:attempts,requetes:0,reseauDeclareAbsent:offline,coordonneesMasquees:true,positionGPSReelleTransmise:false,traceOriginaleModifiee:false,hydratationModifiee:false,validationNavigation:false,restrictionsVirageVerifiees:false,barrieresToutesVerifiees:false,repriseKm:s?.targetKm??null,ecartSimuleMetres:s?Math.round(s.gap):null,raccordMetres:r?.meters??null,deniveleRaccord:null,raccordDepartMetres:r?.startGap??null,raccordArriveeMetres:r?.endGap??null,metresRevetementInconnu:r?.unknownSurfaceMetres??null,voiesExploitables:r?.ways??null,noeuds:r?.nodes??null,segments:r?.edges??null,voiesEcartees:r?.excludedWays??null,noeudsVisites:r?.visited??null};}
