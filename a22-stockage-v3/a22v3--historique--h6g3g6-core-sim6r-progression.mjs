// Extension indépendante : règles expérimentales, données fictives uniquement.
import {endurance,enduranceFixture,LONG_DEMO} from './a22v3--historique--h6g3g6-core-sim6r-endurance.mjs';
import {constantLoad} from './a22v3--historique--h6g3g6-core-sim6r-load.mjs';
import {DEMO} from './a22v3--historique--h6g3g6-core-sim6r-planning.mjs';
export const ENGINE='CORE-SIM6R-progression-v1';
const floor5=n=>Math.floor(n/5)*5;
export const SCENARIOS=['stable','long','break','resume','incomplete','rise','rpe','unknownRpe','missed','taper','cancel','fatigue','alert','noHistory','oneDay','recovery','afterResume'];
export function fixture(s='stable'){
 if(!SCENARIOS.includes(s))throw Error('Scénario inconnu');
 const input={...DEMO,available:s==='oneDay'?[6]:[1,3,6],fatigue:s==='fatigue'?3:1,alert:s==='alert'};
 const ledger=enduranceFixture(s==='incomplete'?'incomplete':'standard',input.week,s==='rise'?'rise':s==='rpe'?'rpe':'normal');
 const durations=s==='long'?[100,110,120]:[80,80,80];
 for(const e of ledger.entries){const [_,i,j]=e.id.split('-');const w=Number(i),d=Number(j);let m=durations[d];
  if(s==='break'&&w===3||s==='resume'&&w===2||s==='afterResume'&&w===1||s==='noHistory'||s==='missed'&&w===3&&d===2){e.status='missed';e.actualSeconds=e.distanceMeters=e.gainMeters=e.load=e.rpe=null;continue}
  if(s==='resume'&&w===3||s==='afterResume'&&w>=2)m=20;
  e.plannedMinutes=m;e.actualSeconds=m*60;e.distanceMeters=m*350;e.gainMeters=m*3;e.load=constantLoad(e.actualSeconds,s==='rise'&&w===3?150:120);e.rpe=s==='unknownRpe'&&w===3?null:s==='rpe'&&w===3?8:3;
 }
 return {input,ledger,options:{...LONG_DEMO,cycleWeek:s==='recovery'?4:1,eventDate:s==='taper'?'2026-12-20':null,cancelDay:s==='cancel'?6:null},returnConfirmed:s==='break'||s==='resume'};
}
export function progression(input,ledger,options=LONG_DEMO,returnConfirmed=false){
 if(typeof returnConfirmed!=='boolean')throw Error('Confirmation de reprise invalide');
 const b=endurance(input,ledger,null,options),v=b.volume,c=b.charge,p=structuredClone(b.program),weeks=v.weeks,last=weeks[3],prev=weeks[2];
 const complete=weeks.every(w=>w.complete),fresh=input.fatigue!==null&&input.fatigue<=2&&input.sensations==='bonnes'&&!input.alert;
 const noBuild=b.endurance.recoveryWeek||options.cancelDay!==null,known=c.known&&c.weeks.every(w=>w.rpeKnown),recentRpe=c.weeks.slice(2).some(w=>w.highRpe);
 const rowsFor=w=>ledger.entries.filter(e=>e.status==='done'&&e.date>=w.week&&Date.parse(e.date+'T00:00:00Z')<Date.parse(w.week+'T00:00:00Z')+604800000);
 const lastRows=rowsFor(last),lastMinutes=last.actualSeconds===null?null:Math.floor(last.actualSeconds/60),lastLongest=lastRows.length?Math.max(...lastRows.map(e=>Math.floor(e.actualSeconds/60))):null;
 const slots=[];for(let i=0;i<7;i++){if(!input.available.includes(i)||i===0&&v.previousDayRode!==false||slots.at(-1)===i-1)continue;if(slots.length<3)slots.push(i)}
 let mode='maintien ou réduction',reason='Référence prudente existante conservée.',increment=0,reference=lastMinutes,priorPositive=null;
 const blockers=[];if(!complete)blockers.push('Historique incomplet');if(!fresh)blockers.push('Fatigue, sensations ou alerte défavorables');if(!known)blockers.push('FC ou ressenti incomplets');if(recentRpe)blockers.push('Effort ressenti élevé');if(noBuild)blockers.push('Récupération, événement proche ou annulation');
 function write(minutes,selected,kind){for(let i=0;i<p.days.length;i++){const d=p.days[i],j=selected.indexOf(i),n=j<0?0:minutes[j];delete d.experiment;d.minutes=n;d.type=n?kind==='reprise'?'Reprise douce facultative':j===minutes.length-1?'Endurance longue facile':'Endurance facile':'Repos';d.intensity=n?'Facile, sans objectif de performance':'—';d.reason=n?reason:!d.available?'Jour indisponible.':'Repos : aucun rattrapage.';d.phases=n?[{name:'Échauffement facile',minutes:10},{name:'Roulage facile',minutes:n-20},{name:'Retour au calme',minutes:10}].filter(x=>x.minutes>0):[];d.distanceTargetKm=null;d.gainCeilingMeters=null}p.weeklyMinutes=minutes.reduce((a,x)=>a+x,0);p.weeklyBudget=p.weeklyMinutes;p.context=mode;p.candidateAvailable=false;p.gridChangeAllowed=false;p.method='Règles expérimentales de progression CORE-SIM6R, aucune prescription réelle.';}
 if(blockers.length===0&&last.actualSeconds===0){
  priorPositive=[...weeks.slice(0,3)].reverse().find(w=>w.actualSeconds>0)??null;
  if(returnConfirmed&&priorPositive&&slots.length){const priorLongest=Math.max(...rowsFor(priorPositive).map(e=>Math.floor(e.actualSeconds/60)));const budget=Math.min(60,floor5(priorPositive.actualSeconds/60*.4)),cap=Math.min(30,floor5(priorLongest*.5));const n=Math.min(2,slots.length,Math.floor(budget/20));if(n&&cap>=20){const m=Math.min(cap,floor5(budget/n));mode='reprise progressive';reason='Interruption confirmée, reprise explicitement autorisée : volume et durée réduits.';write(Array(n).fill(m),slots.slice(0,n),'reprise')}}
  if(mode!=='reprise progressive')reason='Interruption : reprise non autorisée ou référence antérieure insuffisante.';
 }else if(blockers.length===0&&last.actualSeconds>0&&prev.actualSeconds===0){
  if(returnConfirmed&&!c.increase&&last.missedSessions===0&&lastRows.length&&lastRows.length<=slots.length){const m=lastRows.map(e=>floor5(e.actualSeconds/60)).sort((a,b)=>a-b);if(m.every(x=>x>=20)&&m.reduce((a,x)=>a+x,0)<=1200){mode='consolidation de reprise';reason='Une semaine réalisée après interruption : répéter sans hausse.';write(m,slots.slice(0,m.length),'reprise')}}
 }else if(blockers.length===0&&last.actualSeconds>0&&prev.actualSeconds>0){
  if(c.increase)blockers.push('Hausse de charge');if(last.missedSessions||prev.missedSessions)blockers.push('Séances non réalisées');if(last.actualSeconds<prev.actualSeconds*.9||last.actualSeconds>prev.actualSeconds*1.1)blockers.push('Volume récent instable');if(lastRows.length<2||lastRows.length>slots.length)blockers.push('Créneaux insuffisants');if(v.baselineMinutes!==lastMinutes)blockers.push('Référence médiane inférieure au dernier volume');
  const m=lastRows.map(e=>floor5(e.actualSeconds/60)).sort((a,b)=>a-b);if(m.some(x=>x<20)||m.reduce((a,x)=>a+x,0)!==lastMinutes)blockers.push('Durées de référence non adaptées');
  const smallStep=lastMinutes>=50&&lastMinutes<100?5:floor5(lastMinutes*.05);const extra=Math.min(15,smallStep,Math.max(0,1200-lastMinutes));if(extra<5)blockers.push('Marge de progression insuffisante');
  if(!blockers.length){let left=extra;for(let i=m.length-1;i>=0&&left>=5;i--){m[i]+=5;left-=5}increment=extra-left;mode='progression conditionnelle';reason='Deux semaines récentes stables, charge et ressenti documentés : ajout limité de minutes faciles.';write(m,slots.slice(0,m.length),'progression')}
 }
 if(blockers.length)reason=blockers.join(' ; ')+'. Aucun accroissement.';
 return {mode:'simulation',engine:ENGINE,week:input.week,decision:mode,reason,blockers,referenceMinutes:reference,legacyMinutes:b.program.weeklyMinutes,plannedMinutes:p.weeklyMinutes,incrementMinutes:increment,recentLongestMinutes:lastLongest,plannedLongestMinutes:Math.max(...p.days.map(d=>d.minutes)),returnConfirmed,previousPositiveWeek:priorPositive?.week??null,program:p,volume:v,charge:c,activated:false,gridChangeAllowed:false,causalEffectProven:false};
}
export function scenario(s){const f=fixture(s);return progression(f.input,f.ledger,f.options,f.returnConfirmed)}
