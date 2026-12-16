// R12H: experimental longitudinal direction from consecutive accepted matches, never turn guidance.
import {createQualityMatcher} from '../banc-r12e-qualite/quality.mjs';
const finite=x=>typeof x==='number'&&Number.isFinite(x);
export function createDirectionMatcher(model){
 const inner=createQualityMatcher(model);let rows=[];
 const tally={forward:0,backward:0,undetermined:0,unmatched:0};
 function observe(f,wall){
  const r=inner.observe(f,wall);
  const out=direction=>({...r,direction,directionProven:false,directionGuidanceActive:false});
  if(r.kind!=='matched-shadow'){rows=[];tally.unmatched++;return out('undetermined')}
  if(!finite(f.speed)||f.speed<1.5||f.speed>25){rows=[];tally.undetermined++;return out('undetermined')}
  const p={t:f.t,along:r.approximateAlongM,accuracy:f.accuracy};
  const prev=rows.at(-1);
  if(prev&&(p.t-prev.t<=0||p.t-prev.t>4000))rows=[];
  rows.push(p);rows=rows.filter(x=>p.t-x.t<=15000).slice(-12);
  let direction='undetermined';
  const first=rows[0],span=p.t-first.t,delta=p.along-first.along,threshold=Math.max(20,first.accuracy+p.accuracy+5);
  if(rows.length>=4&&span>=3000&&Math.abs(delta)>threshold){
   let absolute=0,opposing=0;const sign=Math.sign(delta);
   for(let i=1;i<rows.length;i++){const d=rows[i].along-rows[i-1].along;absolute+=Math.abs(d);if(sign*d<0)opposing+=Math.abs(d)}
   // Small jitter is allowed but a turn-around must not be presented as continuing forward.
   const lastStep=p.along-rows.at(-2).along;
   if(absolute<=1.5*Math.abs(delta)&&opposing<=Math.min(8,Math.abs(delta)*0.15)&&sign*lastStep>0)direction=sign>0?'forward':'backward';
  }
  tally[direction]++;return out(direction);
 }
 function gap(){rows=[];return {...inner.gap(),direction:'undetermined',directionProven:false,directionGuidanceActive:false}}
 function summary(){const base=inner.summary();return {...base,direction:{schema:'R12H-direction-shadow-v1',counts:{...tally},countsConsistent:tally.forward+tally.backward+tally.undetermined===base.confirmed&&tally.unmatched+tally.forward+tally.backward+tally.undetermined===base.accepted+base.rejected,experimentalThresholds:true,directionProven:false,coordinatesExported:false,privateProgressExported:false,directionGuidanceActive:false}}}
 return Object.freeze({observe,gap,summary});
}
