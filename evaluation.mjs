import {sameActivity} from './dedup.mjs';
export function independentHistory(history){const kept=[];for(const r of history){if(!kept.some(x=>x===r||sameActivity({report:x},{report:r})))kept.push(r);}return kept;}
const f=Number.isFinite;
export function evaluate(r,history=[]){
 history=independentHistory(history);
 const bands=r.bands??[], eligible=bands.filter(b=>b.seconds>=120&&b.cadenceCoverage>=80&&f(b.below)&&f(b.above));
 const weight=b=>b.seconds*b.cadenceCoverage/100;
 const total=eligible.reduce((s,b)=>s+weight(b),0);
 const score=total>=300?10*eligible.reduce((s,b)=>s+weight(b)*Math.max(0,1-(b.below+b.above)/100),0)/total:null;
 const positives=[],improvements=[];
 for(const b of eligible){if(b.below+b.above<=15)positives.push(`${b.label} : cadence généralement entre les seuils de changement de braquet.`);if(b.below>=25)improvements.push(`${b.label} : envisager un braquet plus facile plus tôt, sans augmenter l’effort.`);if(b.above>=25)improvements.push(`${b.label} : cadence souvent au-dessus du seuil haut ; adapter au terrain et à l’objectif.`)}
 const comparisons=[];
 for(const b of bands){if(b.seconds<120||!(b.hrCoverage>=80)||!f(b.hr)||!f(b.speed))continue;const peers=history.filter(p=>Date.parse(p.date)<Date.parse(r.date)).map(p=>p.bands?.find(x=>x.label===b.label)).filter(x=>x&&x.seconds>=120&&x.hrCoverage>=80&&f(x.hr)&&Math.abs(x.hr-b.hr)<=5&&f(x.speed));if(peers.length<3)continue;const key=b.vam!=null?'vam':'speed';const values=peers.map(x=>x[key]).filter(x=>f(x)&&x>0).sort((a,b)=>a-b);if(values.length<3||!f(b[key]))continue;const mid=values.length>>1,ref=values.length%2?values[mid]:(values[mid-1]+values[mid])/2;comparisons.push({label:b.label,metric:key,reference:ref,change:100*(b[key]/ref-1),count:values.length});}
 return {score,positives,improvements,comparisons,efficiency:r.cardiac?.coverage>=.8&&f(r.efficiency?.speedHr)?r.efficiency.speedHr:null};
}
