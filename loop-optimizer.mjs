import {cardinalDirection} from './cardinal-direction.mjs';
import {auditLoop} from './loop-planner.mjs';
// Bounded beam search on audited directed edges. No synthetic closing edge.
export function optimizeLoops(graph,start,target,{beamWidth=160,maxStates=50000,maxResults=24,distanceError=.01,gainError=.05,direction=null}={}){
 const {minKm,maxKm,minGain,maxGain}=target??{};
 if(![minKm,maxKm,minGain,maxGain].every(Number.isFinite)||minKm<=0||maxKm<minKm||minGain<0||maxGain<minGain||!graph.nodes.has(start)||![beamWidth,maxStates,maxResults].every(x=>Number.isInteger(x)&&x>0)||![distanceError,gainError].every(x=>Number.isFinite(x)&&x>=0&&x<1))throw Error('Paramètres invalides');
 if(direction!==null&&!['N','S','E','O'].includes(direction))throw Error('Direction invalide');
 const midK=(minKm+maxKm)/2,midG=(minGain+maxGain)/2;
 const robust=(k,g)=>k*(1-distanceError)>=minKm&&k*(1+distanceError)<=maxKm&&g*(1-gainError)>=minGain&&g*(1+gainError)<=maxGain;
 const score=(k,g)=>Math.abs(k-midK)/Math.max(.1,(maxKm-minKm)/2)+Math.abs(g-midG)/Math.max(1,(maxGain-minGain)/2);
 const origin=graph.nodes.get(start),results=[],seen=new Set();let frontier=[{ids:[start],edges:[],km:0,gain:0}],expanded=0,pruned=false;
 while(frontier.length&&expanded<maxStates){const next=[];for(const s of frontier){if(expanded>=maxStates)break;expanded++;for(const e of graph.adjacency.get(s.ids.at(-1))??[]){
 if(e.verified!==true||e.bicycleAllowed!==true||e.surface!=='asphalt'||!Number.isFinite(e.length)||e.length<=0||!Number.isFinite(e.gain)||e.gain<0)continue;
 const km=s.km+e.length/1000,gain=s.gain+e.gain;if(km>maxKm||gain>maxGain)continue;
 const ids=[...s.ids,e.toNode],edges=[...s.edges,e];
 if(e.toNode===start){if(ids.length<4)continue;const route={points:ids.map(id=>graph.nodes.get(id)),segments:edges};const audit=auditLoop(route,origin,target);if(!audit.accepted||(direction&&cardinalDirection(route.points,origin)!==direction))continue;
 const key=edges.map(x=>`${x.wayId}:${[x.fromNode,x.toNode].sort().join(':')}`).sort().join('|');if(seen.has(key))continue;seen.add(key);results.push({route,audit,robust:robust(audit.km,audit.gain),score:score(audit.km,audit.gain)});continue;}
 if(s.ids.includes(e.toNode))continue;
 next.push({ids,edges,km,gain});
 }}
 // Keep diverse distance/gain bins rather than only the closest partial path.
 const bins=new Map();for(const s of next){const key=`${s.ids.at(-1)}:${Math.floor(s.km/Math.max(.1,midK/20))}:${Math.floor(s.gain/Math.max(1,midG/20))}`;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(s);}
 const ordered=[...bins.values()];if(direction)ordered.sort((a,b)=>Number(cardinalDirection(b[0].ids.map(id=>graph.nodes.get(id)),origin)===direction)-Number(cardinalDirection(a[0].ids.map(id=>graph.nodes.get(id)),origin)===direction));frontier=[];for(let i=0;frontier.length<beamWidth&&ordered.some(b=>b.length>i);i++)for(const b of ordered){if(b[i]&&frontier.length<beamWidth)frontier.push(b[i]);}if(frontier.length<next.length)pruned=true;
 }
 results.sort((a,b)=>Number(b.robust)-Number(a.robust)||a.score-b.score);
 return {accepted:results.slice(0,maxResults),found:results.length,expanded,limited:pruned||frontier.length>0||expanded>=maxStates,assumedErrors:{distanceError,gainError}};
}
