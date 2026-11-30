import {buildRoadNetwork,networkSummary} from './road-network.mjs';
const endpoints=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter'];
async function json(fetcher,url,options={}){const r=await fetcher(url,{...options,signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error(`HTTP ${r.status}`);return r.json();}
export async function loadGeography(origin,radiusKm,{fetcher=fetch,cache=null,now=Date.now(),maxNodes=20000}={}){
 if(!Number.isFinite(origin?.lat)||!Number.isFinite(origin?.lon)||Math.abs(origin.lat)>85||Math.abs(origin.lon)>180||!Number.isFinite(radiusKm)||radiusKm<1||radiusKm>60)throw Error('Zone invalide');
 const key=`geo-v2:${origin.lat}:${origin.lon}:${radiusKm}`;let data=await cache?.get(key);let cached=!!(data&&now-data.time>=0&&now-data.time<7*86400000);
 if(!cached){let elements,errors=[];const q=`[out:json][timeout:50];way[highway](around:${Math.round(radiusKm*1000)},${origin.lat},${origin.lon});(._;rel(bw)[type~"^restriction"];>;);out body;`;
 for(const url of endpoints){try{const result=await json(fetcher,url,{method:'POST',body:new URLSearchParams({data:q})});if(result.remark||!Array.isArray(result.elements)||!result.elements.length)throw Error('Réseau incomplet');elements=result.elements;break;}catch(e){errors.push(e.message);}}
 if(!elements)throw Error('Réseau indisponible : '+errors.join('; '));
 const base=buildRoadNetwork(elements),ids=[...new Set(base.edges.flatMap(e=>[e.fromNode,e.toNode]))];if(ids.length>maxNodes)throw Error('Zone trop volumineuse : réduire ou découper la zone');
 const elevations=[];for(let i=0;i<ids.length;i+=100){const batch=ids.slice(i,i+100),nodes=batch.map(id=>base.nodes.get(id));const url='https://api.open-meteo.com/v1/elevation?'+new URLSearchParams({latitude:nodes.map(n=>n.lat).join(','),longitude:nodes.map(n=>n.lon).join(',')});const r=await json(fetcher,url);if(!Array.isArray(r.elevation)||r.elevation.length!==batch.length)throw Error('Réponse altimétrique incomplète');batch.forEach((id,j)=>{if(Number.isFinite(r.elevation[j]))elevations.push([id,r.elevation[j]]);});}
 data={time:now,elements,elevations};await cache?.set(key,data);}
 const graph=buildRoadNetwork(data.elements,new Map(data.elevations));return {graph,sectors:networkSummary(graph,origin),cached,time:data.time,source:'OpenStreetMap / Open-Meteo elevation',coverage:graph.edges.length?graph.edges.filter(e=>e.gain!==null).reduce((s,e)=>s+e.length,0)/graph.edges.reduce((s,e)=>s+e.length,0):0};
}
export function browserGeoCache(storage=globalThis.localStorage){return {get:async k=>{try{return JSON.parse(storage.getItem(k));}catch{return null;}},set:async(k,v)=>{try{storage.setItem(k,JSON.stringify(v));}catch{/* quota: continue without cache */}}};}
