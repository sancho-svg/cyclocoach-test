import {inspectLocalFit,MAX_BYTES} from '../banc-r5-fit/fit-preview.mjs';
import {readFIT,records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {chooseWindows} from '../banc-r5-intervalles/intervals.mjs';
import {compareCadences} from '../banc-r5-cadences/cadences.mjs';
import {compareFineCadences} from '../banc-r7b-cadences-fines/cohorts.mjs';
import {POLICY} from '../banc-r7-cadences/repeatability.mjs';
import {summarizeAudit,diagnostic as auditDiagnostic,lines as auditLines} from '../banc-r7e-exclusions/audit.mjs';
import {inspectSelection} from '../banc-r7d-historique/pilot.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const round=x=>Math.round(x*100)/100;
const median=a=>{const b=[...a].sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length?round(b.length%2?b[i]:(b[i-1]+b[i])/2):null;};
const valid=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
// Independent descriptive cohorts: no ranking, no between-cadence effect estimate.
export function describeCohorts(reports,{fine=false}={}){
 const cells=new Map();
 for(const {preview:p,cadences:c} of reports){
  if(p.kind!=='road'||!c.eligible||!['strict','provisional-interior'].includes(c.mode))continue;
  const day=new Date(p.startMs).toISOString().slice(0,10);
  for(const g of c.summary.groups){
   if(!Number.isSafeInteger(g.seconds)||g.seconds<=0||!Number.isSafeInteger(g.blocks)||g.blocks<=0||!valid(g.speedKmh,.00001,108)||!valid(g.heart,35,220)||g.heartSeconds!==g.seconds)continue;
   if(g.slope!=='0 %'&&!valid(g.vam,.00001,10800))continue;
   const cell=[c.mode,g.slope,g.cadence,...(fine?[g.gradeCell,g.hrCell]:[])],k=JSON.stringify(cell);
   const v=cells.get(k)??{mode:c.mode,slope:g.slope,cadence:g.cadence,gradeCell:fine?g.gradeCell:null,heartCell:fine?g.hrCell:null,days:new Map()};
   const a=v.days.get(day)??{seconds:0,blocks:0,speed:0,vam:0,heart:0};
   a.seconds+=g.seconds;a.blocks+=g.blocks;a.speed+=g.seconds*g.speedKmh;a.vam+=g.seconds*(g.vam??0);a.heart+=g.seconds*g.heart;
   v.days.set(day,a);cells.set(k,v);
  }
 }
 return [...cells.values()].map(({days,...v})=>{
  const all=[...days.values()],qualified=all.filter(x=>x.seconds>=POLICY.minSeconds&&x.blocks>=POLICY.minBlocks),enough=qualified.length>=POLICY.minDays;
  return {...v,observedDays:all.length,qualifiedDays:qualified.length,observedSeconds:all.reduce((s,x)=>s+x.seconds,0),qualifiedSeconds:qualified.reduce((s,x)=>s+x.seconds,0),descriptiveAvailable:enough,
   speedKmh:enough?median(qualified.map(x=>x.speed/x.seconds)):null,vam:enough&&v.slope!=='0 %'?median(qualified.map(x=>x.vam/x.seconds)):null,heart:enough?median(qualified.map(x=>x.heart/x.seconds)):null,vamPerHeart:enough&&v.slope!=='0 %'?median(qualified.map(x=>x.vam/x.heart)):null};
 }).sort((a,b)=>a.slope.localeCompare(b.slope)||a.cadence.localeCompare(b.cadence)||a.mode.localeCompare(b.mode)||a.gradeCell-b.gradeCell||a.heartCell-b.heartCell);
}
export function summarizeHistory(coarse,fine,timers,{active=()=>true}={}){
 const r=summarizeAudit(coarse,fine,timers,{active});check(active(),'Interruption');
 const independent={coarse:describeCohorts(coarse),fine:describeCohorts(fine,{fine:true})};check(active(),'Interruption');
 return {...r,independent,independentLimits:'Observations indépendantes, une médiane par date UTC, au moins 60 secondes et 3 blocs par date, 3 dates qualifiées. Aucune comparaison causale entre cadences, conditions de roulage non appariées, modes temporels séparés.'};
}
export async function inspectHistory(files,{active=()=>true}={}){
 check(Array.isArray(files)&&files.length>=1&&files.length<=POLICY.maxFiles&&files.every(b=>b instanceof Uint8Array&&b.length>=14&&b.length<=MAX_BYTES)&&files.reduce((s,b)=>s+b.length,0)<=POLICY.maxBatchBytes,'Lot FIT hors périmètre');
 const coarse=[],fine=[],timers=[];
 for(const raw of files.map(b=>b.slice())){check(active(),'Interruption');const p=await inspectLocalFit(raw,{active}),messages=readFIT(raw.buffer),gate=chooseWindows(messages),rows=records(messages),eligible=p.kind==='road',windows=eligible?gate.windows:[];
  const common={crcVerified:p.crcVerified,eligible,mode:gate.mode,strictTimerVerified:gate.strict};
  coarse.push({preview:p,cadences:{...common,summary:compareCadences(rows,windows,p.timerSeconds,active)}});
  fine.push({preview:p,cadences:{...common,summary:compareFineCadences(rows,windows,p.timerSeconds,active)}});
  timers.push({mode:gate.mode,reason:gate.reason});
 }
 return summarizeHistory(coarse,fine,timers,{active});
}
export const inspectFiles=(files,options={})=>inspectSelection(files,{...options,analyze:inspectHistory});
export function diagnostic(r){const d=auditDiagnostic(r);const count=a=>({groups:a.length,observedOnThreeDates:a.filter(x=>x.observedDays>=3).length,displayable:a.filter(x=>x.descriptiveAvailable).length});return {...d,independent:{coarse:count(r.independent.coarse),fine:count(r.independent.fine)}};}
export function lines(r){const out=[auditLines(r),'','Observations indépendantes (pas de classement)',r.independentLimits];for(const k of ['coarse','fine']){const groups=r.independent[k];out.push('',k==='coarse'?'Catégories générales':'Cellules fines',groups.length+' groupes ; '+groups.filter(x=>x.descriptiveAvailable).length+' affichables');for(const g of groups.filter(x=>x.descriptiveAvailable))out.push(g.slope+' | '+g.cadence+' tr/min | '+g.mode+(k==='fine'?' | pente '+g.gradeCell+' à moins de '+(g.gradeCell+.5)+' % | FC '+g.heartCell+' à moins de '+(g.heartCell+5)+' bpm':'')+' | '+g.qualifiedDays+' dates | '+g.speedKmh+' km/h | VAM '+(g.vam??'—')+' | FC '+g.heart+' bpm | VAM/FC '+(g.vamPerHeart??'—'));}return out.join('\n');}
