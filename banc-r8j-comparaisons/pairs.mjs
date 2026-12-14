// R8J: matched within-ride descriptive differences, one median per UTC date.
// No causal inference, no grid update. Conditions, power and cardiac lag remain uncontrolled.
const modes=['strict','provisional-interior','conditional-candidate'];
const slopes=['0 %','1–2 %','3–4 %','5–6 %','7–8 %','9–10 %','11 % et +'];
const bands=Array.from({length:12},(_,i)=>(60+5*i)+'–'+(64+5*i));
const valid=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const check=(x,m)=>{if(!x)throw Error(m)};
const round=x=>Math.round(x*100)/100;
const med=a=>{const b=[...a].sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length?(b.length%2?b[i]:(b[i-1]+b[i])/2):null};
export const policy=Object.freeze({minSeconds:60,minBlocks:3,maxHeartDifference:5,minDays:3,sensitivityDays:4,speedMargin:.2,vamMargin:20});
export const createPairs=()=>({coarse:new Map(),fine:new Map(),seen:new Set(),qualifiedRides:0});
function good(g,fine){
 return slopes.includes(g.slope)&&bands.includes(g.cadence)&&Number.isSafeInteger(g.seconds)&&g.seconds>=policy.minSeconds&&Number.isSafeInteger(g.blocks)&&g.blocks>=policy.minBlocks&&g.heartSeconds===g.seconds&&valid(g.heart,35,220)&&valid(g.speedKmh,.00001,108)&&(g.slope==='0 %'||valid(g.vam,.00001,10800))&&(!fine||(valid(g.gradeCell,-.5,30)&&Number.isInteger(g.gradeCell*2)&&valid(g.hrCell,35,220)&&g.hrCell%5===0));
}
export function collect(map,groups,mode,day,fine=false){
 check(modes.includes(mode)&&/^\d{4}-\d{2}-\d{2}$/.test(day),'Date ou mode invalide');
 const byKey=new Map();
 const key=(g,c)=>JSON.stringify([g.slope,c,...(fine?[g.gradeCell,g.hrCell]:[])]);
 for(const g of groups.filter(g=>good(g,fine))){let k=key(g,g.cadence);check(!byKey.has(k),'Groupe dupliqué');byKey.set(k,g);}
 for(const a of byKey.values()){
  const b=byKey.get(key(a,bands[bands.indexOf(a.cadence)+1]));if(!b||Math.abs(a.heart-b.heart)>policy.maxHeartDifference)continue;
  const k=JSON.stringify([mode,a.slope,a.cadence,b.cadence,...(fine?[a.gradeCell,a.hrCell]:[])]),v=map.get(k)??{mode,slope:a.slope,lower:a.cadence,higher:b.cadence,gradeCell:fine?a.gradeCell:null,heartCell:fine?a.hrCell:null,days:new Map(),rides:0};
  const d=v.days.get(day)??[],flat=a.slope==='0 %';
  d.push({speed:b.speedKmh-a.speedKmh,vam:flat?null:b.vam-a.vam,heart:b.heart-a.heart,ratio:flat?null:b.vam/b.heart-a.vam/a.heart});
  v.days.set(day,d);v.rides++;map.set(k,v);
 }
}
export function observePairs(p,{id,day,mode,coarse,fine}){
 check(!p.seen.has(id),'Sortie déjà comparée');p.seen.add(id);p.qualifiedRides++;
 collect(p.coarse,coarse,mode,day);collect(p.fine,fine,mode,day,true);
}
export function sensitivity(a,margin){
 if(a.length<policy.sensitivityDays)return null;
 const full=med(a),rest=a.map((_,i)=>med(a.filter((_,j)=>i!==j))),lo=Math.min(full,...rest),hi=Math.max(full,...rest);
 const status=lo>margin?'positive-descriptive':hi< -margin?'negative-descriptive':lo>=-margin&&hi<=margin?'within-pilot-margin':'unstable-or-small';
 return {status,range:[round(Math.min(...rest)),round(Math.max(...rest))]};
}
export function describePairs(map){
 return [...map.values()].map(({days,...v})=>{
  const flat=v.slope==='0 %',d=[...days.values()].map(rs=>Object.fromEntries(['speed','vam','heart','ratio'].map(k=>[k,flat&&['vam','ratio'].includes(k)?null:med(rs.map(r=>r[k]))]))),enough=d.length>=policy.minDays;
  const metric=k=>enough&&!(flat&&['vam','ratio'].includes(k))?round(med(d.map(x=>x[k]))):null;
  return {...v,days:d.length,displayable:enough,speedDelta:metric('speed'),vamDelta:metric('vam'),heartDelta:metric('heart'),ratioDelta:metric('ratio'),speedSensitivity:enough?sensitivity(d.map(x=>x.speed),policy.speedMargin):null,vamSensitivity:enough&&!flat?sensitivity(d.map(x=>x.vam),policy.vamMargin):null};
 }).sort((a,b)=>modes.indexOf(a.mode)-modes.indexOf(b.mode)||slopes.indexOf(a.slope)-slopes.indexOf(b.slope)||bands.indexOf(a.lower)-bands.indexOf(b.lower)||a.gradeCell-b.gradeCell||a.heartCell-b.heartCell);
}
export function finishPairs(p){
 const sports={coarse:describePairs(p.coarse),fine:describePairs(p.fine)};
 const count=rows=>Object.fromEntries(modes.map(mode=>{const a=rows.filter(x=>x.mode===mode);return [mode,{candidates:a.length,displayable:a.filter(x=>x.displayable).length,sensitivityEligible:a.filter(x=>x.speedSensitivity!==null).length,stableSpeedDirection:a.filter(x=>['positive-descriptive','negative-descriptive'].includes(x.speedSensitivity?.status)).length,stableVamDirection:a.filter(x=>['positive-descriptive','negative-descriptive'].includes(x.vamSensitivity?.status)).length,bySlope:Object.fromEntries(slopes.map(s=>[s,a.filter(x=>x.slope===s&&x.displayable).length]))}]}));
 return {summary:{qualifiedRides:p.qualifiedRides,coarse:count(sports.coarse),fine:count(sports.fine),policy,optimalCadenceDetermined:false,learningEligible:false,gridChangeAuthorized:false},sports};
}
export function publicReport(r){const {sports,pairSports,...safe}=r;return safe;}
export function lines(r){
 const out=['Comparaisons intra-sortie, cadence haute moins cadence basse. Médiane par date UTC. Pas de preuve causale. Vent, relief intra-bloc, fatigue et puissance non contrôlés.'];
 for(const mode of modes){out.push('',mode==='strict'?'STRICT':mode==='provisional-interior'?'PROVISOIRE':'CONDITIONNEL — EXPÉRIMENTAL');for(const kind of ['coarse','fine']){out.push(kind==='coarse'?'Pentes générales':'Cellules fines');const a=r.pairSports[kind].filter(x=>x.mode===mode&&x.displayable);if(!a.length)out.push('Aucune comparaison répétée sur 3 dates.');for(const g of a)out.push(g.slope+' | '+g.lower+' → '+g.higher+' tr/min'+(kind==='fine'?' | pente '+g.gradeCell+' à moins de '+(g.gradeCell+.5)+' % | FC '+g.heartCell+' à moins de '+(g.heartCell+5)+' bpm':'')+' | '+g.days+' dates','Écarts médians : vitesse '+g.speedDelta+' km/h | VAM '+(g.vamDelta??'—')+' m/h | FC '+g.heartDelta+' bpm | VAM/FC '+(g.ratioDelta??'—'),'Sensibilité vitesse : '+(g.speedSensitivity?.status??'insuffisante')+' | VAM : '+(g.vamSensitivity?.status??'—'));}}
 return out.join('\n')+'\n\n'+JSON.stringify(publicReport(r),null,2);
}
