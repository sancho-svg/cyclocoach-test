import {auditLoop} from './loop-planner.mjs';
import {cardinalDirection} from './cardinal-direction.mjs';
// Separate local database: no change to the existing FIT/settings schema.
export function openRouteMemory(){return new Promise((resolve,reject)=>{const q=indexedDB.open('CycloCoachRoutes',1);q.onupgradeneeded=()=>q.result.createObjectStore('routes',{keyPath:'key'});q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});}
export function rememberCandidate(candidate,now=Date.now()){
 const p=candidate.route.points,s=candidate.route.segments;
 if(!candidate.audit?.accepted||p.length!==s.length+1||p[0].id!==p.at(-1).id)throw Error('Boucle non validée');
 const steps=s.map(e=>({wayId:e.wayId,fromNode:e.fromNode,toNode:e.toNode}));
 return {key:JSON.stringify(steps),start:p[0].id,origin:{lat:p[0].lat,lon:p[0].lon},steps,savedAt:now};
}
export function recallCandidates(records,graph,start,target,{now=Date.now(),maxAge=30*86400000}={}){
 const origin=graph.nodes.get(start),out={N:[],S:[],E:[],O:[]};if(!origin)return out;
 for(const r of records){if(!r||r.start!==start||r.origin?.lat!==origin.lat||r.origin?.lon!==origin.lon||!Number.isFinite(r.savedAt)||r.savedAt>now||now-r.savedAt>maxAge||!Array.isArray(r.steps)||r.steps.length<3)continue;
 let node=start;const points=[origin],segments=[],visited=new Set([start]);let valid=true;
 for(const [i,s] of r.steps.entries()){if(!s||s.fromNode!==node){valid=false;break;}const e=(graph.adjacency.get(node)??[]).find(e=>e.wayId===s.wayId&&e.toNode===s.toNode&&e.fromNode===node);const p=graph.nodes.get(s.toNode);if(!e||!p||!Number.isFinite(e.gain)||!Number.isFinite(e.length)||e.length<=0||(visited.has(s.toNode)&&!(s.toNode===start&&i===r.steps.length-1))){valid=false;break;}segments.push(e);points.push(p);node=s.toNode;visited.add(node);}
 if(!valid||node!==start)continue;const route={points,segments},audit=auditLoop(route,origin,target),d=cardinalDirection(points,origin);if(!audit.accepted||!d)continue;
 const {minKm,maxKm,minGain,maxGain}=target,k=audit.km,g=audit.gain;out[d].push({route,audit,robust:k*.99>=minKm&&k*1.01<=maxKm&&g*.95>=minGain&&g*1.05<=maxGain,score:Math.abs(k-(minKm+maxKm)/2)/Math.max(.1,(maxKm-minKm)/2)+Math.abs(g-(minGain+maxGain)/2)/Math.max(1,(maxGain-minGain)/2),recalled:true});
 }return out;
}
export function loadRouteMemory(db){return new Promise((resolve,reject)=>{const q=db.transaction('routes').objectStore('routes').getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});}
export function saveRouteMemory(db,records){return new Promise((resolve,reject)=>{const tx=db.transaction('routes','readwrite'),store=tx.objectStore('routes');tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error??Error('Écriture annulée'));try{for(const r of records)store.put(r);}catch(e){tx.abort();}});}
