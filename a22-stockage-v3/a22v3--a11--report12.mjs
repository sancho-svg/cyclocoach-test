// A11: read-only projection of an authenticated/validated A10 simulation document.
import {createFitQualification} from './a22v3--a11--fit-qualified-detail.mjs';
const M='simulation',finite=Number.isFinite, round=x=>Math.round(x*100)/100;
export const titles=['Résumé global','Note globale sur 10','Respect de la grille de cadence','Analyse de la fréquence cardiaque','Vitesse et VAM par pente','Ratio VAM/FC par pente','Coefficient d’efficience globale et comparaison','Palmarès et classement','Points positifs','Points à améliorer','Conclusion et orientation','Courbes de progression et de régression'];
const fail=m=>{throw Error(m)}, copy=structuredClone;
const rank=(value,values)=>finite(value)?{rank:1+values.filter(x=>x>value).length,count:values.length}:null;
const adequate=(m,t)=>m.seconds>=120&&m.seconds/t>=.8;
const metric=(x)=>finite(x)&&x>=0?x:null;
// Graph data: no interpolation or connection across missing values.
export function seriesSegments(points,key){let segments=[],current=[];for(const [i,p] of points.entries()){const value=p[key];if(finite(value)){current.push({index:i,value});}else if(current.length){segments.push(current);current=[];}}if(current.length)segments.push(current);return segments;}
export function svgSeries(points,key){const ss=seriesSegments(points,key),v=ss.flat().map(x=>x.value);if(!v.length)return null;const lo=Math.min(...v),hi=Math.max(...v),px=i=>15+i*290/Math.max(1,points.length-1),py=y=>lo===hi?50:85-(y-lo)/(hi-lo)*70;return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 100" role="img">${ss.map(s=>`${s.length>1?`<polyline fill="none" stroke="#08796b" stroke-width="2" points="${s.map(p=>`${round(px(p.index))},${round(py(p.value))}`).join(' ')}"/>`:''}${s.map(p=>`<circle cx="${round(px(p.index))}" cy="${round(py(p.value))}" r="3" fill="#08796b"/>`).join('')}`).join('')}</svg>`;}
export function createReport12({mode,unified,registry,deps}={}){
 if(mode!==M||!unified?.analyze||!registry?.original||!deps)fail('Simulation et moteurs A10 requis');const detail=createFitQualification({mode,...deps});
 async function generate(document,id,{gridRecord=null}={}){
  const d=copy(document),g=copy(gridRecord);const all=await unified.analyze(d);const q=all.qualified,p=all.consolidated.projection;
  const selected=q.reports.find(x=>x.id===id);if(!selected)fail('FIT représentant qualifié requis; séance locale ou FIT non représentant non pris en charge par A11');
  if(g!==null&&(!g||g.mode!==M||g.sessionId!==id||typeof g.version!=='string'||!g.version.trim()||g.confirmed!==true||g.startMs!==selected.report.startMs||!Array.isArray(g.targets)))fail('Grille historique explicitement associée à la séance requise');
  // Replay from original bytes; ensure the previous qualified report remains unchanged.
  const r=detail.analyze(await registry.original(d.registry,id),g?.targets??null);const {detail:extra,...base}=r;if(JSON.stringify(base)!==JSON.stringify(selected.report))fail('Divergence avec A09');
  const hist=all.consolidated.fitReports;const getSummary=x=>hist.find(y=>y.id===x.id)?.report?.summary??{};
  const getDistance=x=>{const s=getSummary(x);return {value:metric(s.km),source:s.source??'missing',estimated:s.estimated===true};};
  const blocked=q.pending>0||q.selectedFitOverlap;const sameType=q.reports.filter(x=>x.report.activity===r.activity&&x.report.startMs<=r.startMs).sort((a,b)=>a.report.startMs-b.report.startMs||a.id.localeCompare(b.id));
  // A local representative excludes its FIT from the historical qualified projection. Never count that FIT again.
  const timeSeries=[],historyDetails=new Map();
  const chartSpeed=a=>a.activity==='road'?a.detail.roadSpeed:a.speed;
  if(!blocked)for(const x of sameType){const a=x.id===id?r:detail.analyze(await registry.original(d.registry,x.id));historyDetails.set(x.id,a);}
  if(!blocked)for(const x of sameType.slice(-10)){const a=historyDetails.get(x.id),dist=getDistance(x),v=chartSpeed(a);timeSeries.push({id:x.id,startMs:a.startMs,distance:dist.value,speed:adequate(v,a.timerSeconds)?v.mean:null,heart:adequate(a.heart,a.timerSeconds)?a.heart.mean:null,cadence:adequate(a.cadence.positive,a.timerSeconds)?a.cadence.positive.mean:null,ceg:a.detail.ceg.value});}
  const summary=getSummary(selected),road=r.activity==='road';const distance=getDistance(selected);const bands=extra.bands,ad=bands.filter(b=>b.adherenceOK),adSeconds=ad.reduce((s,b)=>s+b.cadenceSeconds,0);const current=extra.ceg.value;
  const prior=timeSeries.filter(x=>x.id!==id&&finite(x.ceg)).at(-1);const priorId=prior?.id??null;
  const eligible=q.comparisons.filter(x=>x.b===id).flatMap(x=>x.groups.filter(b=>b.secondsA>=120&&b.secondsB>=120).map(b=>({...b,previousId:x.a})));
  const positives=[],improve=[];if(adequate(r.heart,r.timerSeconds))positives.push('FC suffisamment documentée selon le seuil expérimental (120 s et 80 %).');if(adSeconds>0)positives.push('Respect temporel de la grille historique calculable sur les intervalles admissibles.');if(!adequate(r.heart,r.timerSeconds))improve.push('Couverture cardiaque insuffisante pour certaines conclusions.');if(!g&&road)improve.push('Grille historique de cette séance non fournie.');if(!r.timerVerified)improve.push('Chronologie du chronomètre non vérifiée.');if(blocked)improve.push('Rapprochements en attente ou chevauchement : résoudre avant toute comparaison.');
  const rankable=!blocked&&road; // palmarès uses all same-type known FIT not just ten.
  const rankSpeeds=[],rankDistances=[];
  if(rankable)for(const x of sameType){const distanceValue=getDistance(x).value;if(finite(distanceValue))rankDistances.push(distanceValue);const a=historyDetails.get(x.id),v=chartSpeed(a);if(a.timerVerified&&adequate(v,a.timerSeconds)&&finite(v.mean))rankSpeeds.push(v.mean);}
  const data=[
   {activity:r.activity,distance,elapsedSeconds:r.elapsedSeconds,timerSeconds:r.timerSeconds,timerVerified:r.timerVerified,observedSeconds:r.observedSeconds,coveragePercent:r.coveragePercent,gain:road||r.activity==='virtual'?{value:metric(summary.gain),source:'résumé FIT, non requalifié'}:null,speed:r.speed,roadSpeedQualified:road?extra.roadSpeed:null,heart:r.heart,maxHeart:extra.maxHeart,cadence:r.cadence,weather:null},
   {score:null,reason:'Barème et prescription confirmée associée non raccordés; aucune note inventée.'},
   {gridVersion:g?.version??null,available:road&&adSeconds>0,reason:!road?'Pente routière non applicable':!g?'Grille historique non associée':adSeconds===0?'Couverture insuffisante':null,bands:road?bands.map(({label,target,seconds,cadenceSeconds,cadenceCoverage,cadence,adherence,below,above,uncertain})=>({label,target,seconds,cadenceSeconds,cadenceCoverage,cadence,adherence,below,above,uncertain})):[],weightedPercent:adSeconds?round(100*ad.reduce((s,b)=>s+b.inTargetSeconds,0)/adSeconds):null,seconds:adSeconds,method:"Deux bornes dans la même catégorie; transitions signalées incertaines, pas d’interpolation; temps de pédalage positif seulement."},
   {mean:r.heart.mean,maxObserved:extra.maxHeart,coveragePercent:r.heart.coveragePercent,seconds:r.heart.seconds,zones:null,zonesReason:'Profil et zones historiques datés non raccordés.'},
   {bands:road?bands.map(({label,seconds,speedSeconds,speedCoverage,speed,vam})=>({label,seconds,speedSeconds,speedCoverage,speed,vam})):[],vamEstimated:true},
   {bands:road?bands.map(({label,pairedSeconds,pairedCoverage,vamHr})=>({label,pairedSeconds,pairedCoverage,vamHr})):[],comparisons:blocked?[]:eligible,method:'VAM estimée sur intervalles appariés avec FC; ≥120 s et ≥80 % de couverture appariée; comparaisons par strates A09, sans normalisation météo.'},
   {...extra.ceg,previousId:!blocked&&finite(current)?priorId:null,previous:!blocked&&finite(current)?prior?.ceg??null:null,deltaPercent:!blocked&&finite(current)&&prior?.ceg>0?round((current/prior.ceg-1)*100):null,normalizedIndex:null,caution:'Indice descriptif, non physiologique, favorise mécaniquement la cadence. Conditions météo et parcours non normalisés.'},
   {distance:rankable?rank(distance.value,rankDistances):null,speed:rankable&&adequate(extra.roadSpeed,r.timerSeconds)?rank(extra.roadSpeed.mean,rankSpeeds):null,scope:'Rangs bruts parmi les FIT représentants route connus jusqu’à cette date; historique potentiellement partiel, non classement à difficulté égale.'},
   {items:positives}, {items:improve},
   {text:'Bilan descriptif fictif. Confirmer objectifs, sensations, météo et récupération avant toute orientation sportive. Aucune prescription automatique.',historyPartial:q.reports.length!==p.groups.length,comparisonsBlocked:blocked,gridChangeAllowed:false,coachEligible:false},
   {points:timeSeries,graphs:Object.fromEntries(['distance','speed','heart','cadence','ceg'].map(k=>[k,{segments:seriesSegments(timeSeries,k),svg:svgSeries(timeSeries,k)}])),scope:'Jusqu’à 10 séances FIT représentants du même type, chronologiques, variations brutes, valeurs manquantes non interpolées. Vitesse route recoupée avec la distance FIT; vitesse indoor/virtuelle descriptive.'}
  ];return {mode:M,id,revision:d.revision,gridChangeAllowed:false,coachEligible:false,activated:false,sections:titles.map((title,i)=>({number:i+1,title,...data[i]}))};
 }
 return Object.freeze({generate});
}
