// R8I: whole-history day-level aggregation, no cross-mode pooling or prescription.
import {compareCadences} from '../banc-r5-cadences/cadences.mjs';
import {compareFineCadences} from '../banc-r7b-cadences-fines/cohorts.mjs';
import {records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const modes=['strict','provisional-interior','conditional-candidate'];
const slopes=['0 %','1–2 %','3–4 %','5–6 %','7–8 %','9–10 %','11 % et +'];
const bands=['1–59',...Array.from({length:12},(_,i)=>(60+5*i)+'–'+(64+5*i)),'120+'];
const valid=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const check=(x,m)=>{if(!x)throw Error(m)};
const round=x=>Math.round(x*100)/100;
const median=a=>{const b=[...a].sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length?round(b.length%2?b[i]:(b[i-1]+b[i])/2):null;};
export function createHistory(){return {coarse:new Map(),fine:new Map(),roadFiles:0,filesWithCoarse:0,filesWithFine:0,seen:new Set()};}
export function addGroups(map,groups,mode,day,fine=false){
 check(modes.includes(mode)&&/^\d{4}-\d{2}-\d{2}$/.test(day),'Mode ou date invalide');
 for(const g of groups){
  if(!slopes.includes(g.slope)||!bands.includes(g.cadence)||!Number.isSafeInteger(g.seconds)||g.seconds<=0||!Number.isSafeInteger(g.blocks)||g.blocks<=0||!valid(g.speedKmh,.00001,108)||!valid(g.heart,35,220)||g.heartSeconds!==g.seconds)continue;
  if(g.slope!=='0 %'&&!valid(g.vam,.00001,10800))continue;
  if(fine&&(!valid(g.gradeCell,-.5,30)||!Number.isInteger(g.gradeCell*2)||!valid(g.hrCell,35,220)||g.hrCell%5!==0))continue;
  const key=JSON.stringify([mode,g.slope,g.cadence,...(fine?[g.gradeCell,g.hrCell]:[])]),v=map.get(key)??{mode,slope:g.slope,cadence:g.cadence,gradeCell:fine?g.gradeCell:null,heartCell:fine?g.hrCell:null,days:new Map()};
  const a=v.days.get(day)??{seconds:0,blocks:0,speed:0,vam:0,heart:0};
  a.seconds+=g.seconds;a.blocks+=g.blocks;a.speed+=g.seconds*g.speedKmh;a.vam+=g.seconds*(g.vam??0);a.heart+=g.seconds*g.heart;v.days.set(day,a);map.set(key,v);
 }
}
export function observe(h,m,kind,id,gate,ordered,active=()=>true,onRide=()=>{}){
 if(kind!=='road')return;
 check(!h.seen.has(id),'Activité routière déjà comptée');h.seen.add(id);h.roadFiles++;
 if(!ordered||!modes.includes(gate.mode)||!gate.windows.length)return;
 const s=m.find(x=>x.global===18).fields,day=new Date((s[2]+631065600)*1000).toISOString().slice(0,10),rows=records(m),timer=s[8]/1000;
 const coarse=compareCadences(rows,gate.windows,timer,active),fine=compareFineCadences(rows,gate.windows,timer,active);
 if(coarse.acceptedSeconds>0)h.filesWithCoarse++;if(fine.acceptedSeconds>0)h.filesWithFine++;
 addGroups(h.coarse,coarse.groups,gate.mode,day);addGroups(h.fine,fine.groups,gate.mode,day,true);onRide({id,day,mode:gate.mode,coarse:coarse.groups,fine:fine.groups,geometrySeconds:coarse.geometrySeconds,coarseSeconds:coarse.acceptedSeconds,fineSeconds:fine.acceptedSeconds});
 check(active(),'Interruption');
}
export function describe(map){
 return [...map.values()].map(({days,...v})=>{
  const all=[...days.values()],q=all.filter(x=>x.seconds>=60&&x.blocks>=3),enough=q.length>=3,flat=v.slope==='0 %';
  return {...v,observedDays:all.length,qualifiedDays:q.length,qualifiedSeconds:q.reduce((s,x)=>s+x.seconds,0),descriptiveAvailable:enough,
  speedKmh:enough?median(q.map(x=>x.speed/x.seconds)):null,vam:enough&&!flat?median(q.map(x=>x.vam/x.seconds)):null,heart:enough?median(q.map(x=>x.heart/x.seconds)):null,vamPerHeart:enough&&!flat?median(q.map(x=>x.vam/x.heart)):null};
 }).sort((a,b)=>modes.indexOf(a.mode)-modes.indexOf(b.mode)||slopes.indexOf(a.slope)-slopes.indexOf(b.slope)||bands.indexOf(a.cadence)-bands.indexOf(b.cadence)||a.gradeCell-b.gradeCell||a.heartCell-b.heartCell);
}
export function finish(h){
 const coarse=describe(h.coarse),fine=describe(h.fine);
 const counts=rows=>Object.fromEntries(modes.map(mode=>{const a=rows.filter(x=>x.mode===mode);return [mode,{groups:a.length,observedOnThreeDates:a.filter(x=>x.observedDays>=3).length,displayable:a.filter(x=>x.descriptiveAvailable).length,bySlope:Object.fromEntries(slopes.map(s=>[s,a.filter(x=>x.slope===s&&x.descriptiveAvailable).length]))}]}));
 return {summary:{roadFiles:h.roadFiles,filesWithCoarse:h.filesWithCoarse,filesWithFine:h.filesWithFine,coarse:counts(coarse),fine:counts(fine),minDates:3,minSecondsPerDate:60,minBlocksPerDate:3,optimalCadenceDetermined:false,learningEligible:false,gridChangeAuthorized:false},sports:{coarse,fine}};
}
export function publicReport(r){const {sports,...safe}=r;return safe;}
export function lines(r){const out=['Observations descriptives, pas de classement. 3 dates UTC, 60 s et 3 blocs par date minimum. Conditions non appariées.'];
 for(const mode of modes){out.push('',mode==='strict'?'STRICT':mode==='provisional-interior'?'PROVISOIRE':'CONDITIONNEL — EXPÉRIMENTAL');for(const kind of ['coarse','fine']){out.push(kind==='coarse'?'Pentes générales':'Cellules fines');for(const slope of slopes){const a=r.sports[kind].filter(g=>g.mode===mode&&g.slope===slope&&g.descriptiveAvailable);if(!a.length){out.push(slope+' : données insuffisantes');continue;}for(const g of a)out.push(slope+' | '+g.cadence+' tr/min'+(kind==='fine'?' | pente '+g.gradeCell+' à moins de '+(g.gradeCell+.5)+' % | FC '+g.heartCell+' à moins de '+(g.heartCell+5)+' bpm':'')+' | '+g.qualifiedDays+' dates | '+g.qualifiedSeconds+' s','Vitesse '+g.speedKmh+' km/h | VAM '+(g.vam??'—')+' m/h | FC '+g.heart+' bpm | VAM/FC '+(g.vamPerHeart??'—'));}}}
 return out.join('\n')+'\n\n'+JSON.stringify(publicReport(r),null,2);
}
