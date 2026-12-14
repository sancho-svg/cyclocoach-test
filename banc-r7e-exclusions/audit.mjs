import {inspectLocalFit,MAX_BYTES} from '../banc-r5-fit/fit-preview.mjs';
import {readFIT,records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {diagnoseTimer} from '../banc-r5-chrono/timer.mjs';
import {chooseWindows} from '../banc-r5-intervalles/intervals.mjs';
import {compareCadences} from '../banc-r5-cadences/cadences.mjs';
import {compareFineCadences} from '../banc-r7b-cadences-fines/cohorts.mjs';
import {describeRepeatability,POLICY} from '../banc-r7-cadences/repeatability.mjs';
import {describeSensitivity} from '../banc-r7c-sensibilite/sensitivity.mjs';
import {inspectSelection,diagnostic as baseDiagnostic,lines as baseLines} from '../banc-r7d-historique/pilot.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const bands=Array.from({length:12},(_,i)=>(60+5*i)+'–'+(64+5*i));
const counts=()=>({sameSlopeAdjacentPairs:0,sameFineCellPairs:0,durationAndBlocks:0,fullHeart:0,closeHeart:0,admissible:0});
function funnel(reports,fine){
 const n=counts();for(const {preview:p,cadences:c} of reports){
  if(p.kind!=='road'||!c.eligible||!['strict','provisional-interior'].includes(c.mode))continue;
  const gs=c.summary.groups;
  for(let i=0;i<gs.length;i++)for(let j=i+1;j<gs.length;j++){
   const a=gs[i],b=gs[j],x=bands.indexOf(a.cadence),y=bands.indexOf(b.cadence);
   if(a.slope!==b.slope||x<0||y<0||Math.abs(x-y)!==1)continue;n.sameSlopeAdjacentPairs++;
   if(fine&&(a.gradeCell!==b.gradeCell||a.hrCell!==b.hrCell))continue;n.sameFineCellPairs++;
   if(![a,b].every(g=>g.sampleSufficientForDisplay===true&&g.seconds>=POLICY.minSeconds&&g.blocks>=POLICY.minBlocks))continue;n.durationAndBlocks++;
   if(![a,b].every(g=>g.heartSeconds===g.seconds&&Number.isFinite(g.heart)&&g.heart>=35&&g.heart<=220))continue;n.fullHeart++;
   if(Math.abs(a.heart-b.heart)>POLICY.maxHeartDifference)continue;n.closeHeart++;
   if(![a,b].every(g=>Number.isFinite(g.speedKmh)&&g.speedKmh>0&&(g.slope==='0 %'||Number.isFinite(g.vam)&&g.vam>0)))continue;n.admissible++;
  }
 }return n;
}
export function summarizeAudit(coarse,fine,timers,{active=()=>true}={}){
 check(coarse.length===fine.length&&fine.length===timers.length,'Lot incohérent');check(active(),'Interruption');
 const c=describeRepeatability(coarse),f=describeSensitivity(fine,{active});
 const modes={strict:0,'provisional-interior':0,'declared-only':0},reasons={};
 for(let i=0;i<timers.length;i++){const t=timers[i];check(Object.hasOwn(modes,t.mode)&&t.mode===coarse[i].cadences.mode&&t.mode===fine[i].cadences.mode,'Mode temporel divergent');modes[t.mode]++;if(t.mode==='declared-only'){const k=t.reason;check(typeof k==='string'&&/^[a-z-]{1,80}$/.test(k),'Motif invalide');reasons[k]=(reasons[k]??0)+1;}}
 const cf=funnel(coarse,false),ff=funnel(fine,true);
 check(cf.admissible===c.candidates.reduce((n,x)=>n+x.rides,0)&&ff.admissible===f.candidates.reduce((n,x)=>n+x.rides,0),'Comptage des paires divergent');
 const stages={coarse:cf,fine:ff},overview={coarseCandidates:c.candidates.length,coarseDisplayable:c.candidates.filter(x=>x.sufficientForDescriptiveDisplay).length,fineCandidates:f.candidates.length,fineDisplayable:f.candidates.filter(x=>x.sufficientForDescriptiveDisplay).length};
 return {...f,audit:{modes,timerRefusals:reasons,stages,overview}};
}
export async function inspectAudit(files,{active=()=>true}={}){
 check(Array.isArray(files)&&files.length>=1&&files.length<=POLICY.maxFiles&&files.every(b=>b instanceof Uint8Array&&b.length>=14&&b.length<=MAX_BYTES)&&files.reduce((s,b)=>s+b.length,0)<=POLICY.maxBatchBytes,'Lot FIT hors périmètre');
 const coarse=[],fine=[],timers=[];
 for(const raw of files.map(b=>b.slice())){check(active(),'Interruption');const p=await inspectLocalFit(raw,{active}),messages=readFIT(raw.buffer),gate=chooseWindows(messages),rows=records(messages),eligible=p.kind==='road',windows=eligible?gate.windows:[];
  const common={crcVerified:p.crcVerified,eligible,mode:gate.mode,strictTimerVerified:gate.strict};
  coarse.push({preview:p,cadences:{...common,summary:compareCadences(rows,windows,p.timerSeconds,active)}});
  fine.push({preview:p,cadences:{...common,summary:compareFineCadences(rows,windows,p.timerSeconds,active)}});
  timers.push({mode:gate.mode,reason:gate.reason||diagnoseTimer(messages).reason});
 }
 return summarizeAudit(coarse,fine,timers,{active});
}
export const inspectFiles=(files,options={})=>inspectSelection(files,{...options,analyze:inspectAudit});
export function diagnostic(r){const d=baseDiagnostic(r);check(r.audit,'Audit manquant');return {...d,audit:r.audit};}
export function lines(r){const a=diagnostic(r).audit;return baseLines(r)+'\n\nMotifs techniques :\n'+JSON.stringify(a,null,2);}
