import {recallCandidates} from './route-memory.mjs';
import {selectDiverse} from './route-diversity.mjs';
import {optimizeLoops} from './loop-optimizer.mjs';
export function searchCardinals(graph,start,target,{budgets=[10000,25000,50000],beamWidth=160,perDirection=3,maxOverlap=.7,memory=[]}={}){
 if(!Array.isArray(budgets)||!budgets.length||budgets.some(b=>!Number.isInteger(b)||b<1)||!Number.isInteger(perDirection)||perDirection<1||perDirection>3)throw Error('Budget invalide');
 const recalled=recallCandidates(memory,graph,start,target);const directions=['N','S','E','O'];const sectors=Object.fromEntries(directions.map(d=>[d,{accepted:selectDiverse(recalled[d],perDirection,maxOverlap),attempts:0,expanded:0,limited:false}]));
 // Independent bounded searches, retry only deficient sectors with larger beams.
 for(let round=0;round<budgets.length;round++)for(const d of directions){const s=sectors[d];if(s.accepted.length>=perDirection||s.exhausted)continue;const r=optimizeLoops(graph,start,target,{direction:d,maxStates:budgets[round],beamWidth:beamWidth*(round+1),maxResults:Math.max(24,perDirection*12)});s.attempts++;s.expanded+=r.expanded;s.limited=r.limited;s.exhausted=!r.limited&&r.found<=r.accepted.length;const key=a=>a.route.segments.map(e=>`${e.wayId}:${[e.fromNode,e.toNode].sort().join(':')}`).sort().join('|');const all=new Map([...s.accepted,...r.accepted].map(a=>[key(a),a]));s.accepted=selectDiverse([...all.values()],perDirection,maxOverlap);s.diversityRejected=all.size-s.accepted.length;}
 return {sectors,total:directions.reduce((n,d)=>n+sectors[d].accepted.length,0),minimumMet:directions.every(d=>sectors[d].accepted.length>=Math.min(2,perDirection))};
}
