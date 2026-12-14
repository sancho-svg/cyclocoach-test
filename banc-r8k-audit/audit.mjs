// R8K: count exclusion stages, not performance or relaxed recommendations.
const modes=['strict','provisional-interior','conditional-candidate'];
const slopes=['0 %','1–2 %','3–4 %','5–6 %','7–8 %','9–10 %','11 % et +'];
const bands=Array.from({length:12},(_,i)=>(60+5*i)+'–'+(64+5*i));
const valid=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const check=(x,m)=>{if(!x)throw Error(m)};
const stageNames=['adjacentSameSlope','sameGrade','sameHeartCell','durationAndBlocks','validMeasures','closeHeart'];
const blank=()=>({rides:0,geometrySeconds:0,coarseSeconds:0,fineSeconds:0,stages:Object.fromEntries(stageNames.map(k=>[k,0])),standard:new Map(),exploratory:new Map()});
export const createAudit=()=>({seen:new Set(),modes:Object.fromEntries(modes.map(m=>[m,blank()]))});
function duration(g,s,b){return Number.isSafeInteger(g.seconds)&&g.seconds>=s&&Number.isSafeInteger(g.blocks)&&g.blocks>=b;}
function measures(g){return g.heartSeconds===g.seconds&&valid(g.heart,35,220)&&valid(g.speedKmh,.00001,108)&&(g.slope==='0 %'||valid(g.vam,.00001,10800));}
function goodCell(g){return slopes.includes(g.slope)&&bands.includes(g.cadence)&&valid(g.gradeCell,-.5,30)&&Number.isInteger(g.gradeCell*2)&&valid(g.hrCell,35,220)&&g.hrCell%5===0;}
function add(m,a,b,day){const key=JSON.stringify([a.slope,a.cadence,b.cadence,a.gradeCell,a.hrCell]),v=m.get(key)??{slope:a.slope,days:new Set(),occurrences:0};v.days.add(day);v.occurrences++;m.set(key,v);}
export function inspectRide(h,{id,day,mode,coarse,fine,geometrySeconds,coarseSeconds,fineSeconds}){
 check(!h.seen.has(id)&&modes.includes(mode)&&/^\d{4}-\d{2}-\d{2}$/.test(day),'Provenance invalide');
 check([geometrySeconds,coarseSeconds,fineSeconds].every(x=>Number.isSafeInteger(x)&&x>=0)&&fineSeconds<=coarseSeconds&&coarseSeconds<=geometrySeconds,'Durées de blocs incohérentes');
 h.seen.add(id);const t=h.modes[mode];t.rides++;t.geometrySeconds+=geometrySeconds;t.coarseSeconds+=coarseSeconds;t.fineSeconds+=fineSeconds;
 const groups=fine.filter(goodCell),seen=new Set(),byBand=new Map();
 for(const g of groups){const k=JSON.stringify([g.slope,g.cadence,g.gradeCell,g.hrCell]);check(!seen.has(k),'Cellule dupliquée');seen.add(k);const j=JSON.stringify([g.slope,g.cadence]),a=byBand.get(j)??[];a.push(g);byBand.set(j,a);}
 for(const a of groups){const next=bands[bands.indexOf(a.cadence)+1];if(!next)continue;
  for(const b of byBand.get(JSON.stringify([a.slope,next]))??[]){
   t.stages.adjacentSameSlope++;
   if(a.gradeCell!==b.gradeCell)continue;t.stages.sameGrade++;
   if(a.hrCell!==b.hrCell)continue;t.stages.sameHeartCell++;
   const standard=duration(a,60,3)&&duration(b,60,3),explore=duration(a,30,2)&&duration(b,30,2);
   if(standard)t.stages.durationAndBlocks++;
   if(!measures(a)||!measures(b))continue;if(standard)t.stages.validMeasures++;
   if(Math.abs(a.heart-b.heart)>5)continue;
   if(standard){t.stages.closeHeart++;add(t.standard,a,b,day);}
   if(explore)add(t.exploratory,a,b,day);
  }
 }
}
function summarize(m){const a=[...m.values()];return {pairs:a.length,occurrences:a.reduce((n,x)=>n+x.occurrences,0),repeatedOnThreeDates:a.filter(x=>x.days.size>=3).length,bySlope:Object.fromEntries(slopes.map(s=>[s,{pairs:a.filter(x=>x.slope===s).length,repeated:a.filter(x=>x.slope===s&&x.days.size>=3).length}]))};}
export function finishAudit(h,pairHistory){
 const results={};
 for(const mode of modes){const t=h.modes[mode],standard=summarize(t.standard),exploratory=summarize(t.exploratory);
  check(standard.pairs===pairHistory.fine[mode].candidates&&standard.repeatedOnThreeDates===pairHistory.fine[mode].displayable,'Divergence avec R8J');
  check(standard.occurrences===t.stages.closeHeart&&exploratory.pairs>=standard.pairs&&exploratory.repeatedOnThreeDates>=standard.repeatedOnThreeDates&&stageNames.every((k,i)=>!i||t.stages[k]<=t.stages[stageNames[i-1]]),'Entonnoir incohérent');
  results[mode]={rides:t.rides,geometrySeconds:t.geometrySeconds,coarseSeconds:t.coarseSeconds,fineSeconds:t.fineSeconds,stages:t.stages,standard,exploratory};
 }
 check(h.seen.size===pairHistory.qualifiedRides,'Nombre de sorties divergent');
 return {schema:'R8K-fine-exclusion-audit-v1',results,standardPolicy:{seconds:60,blocks:3,dates:3},exploratoryPolicy:{seconds:30,blocks:2,dates:3},countsOnly:true,exploratoryPromotionAuthorized:false,optimalCadenceDetermined:false,learningEligible:false,gridChangeAuthorized:false};
}
export function publicReport(r){const {sports,pairSports,...safe}=r;return safe;}
export function lines(r){return 'Audit des exclusions fines — comptages uniquement. Les paires sont des occurrences intra-sortie, non des séances uniques. Le scénario exploratoire ne modifie aucun seuil officiel.\n\n'+JSON.stringify(publicReport(r),null,2);}
