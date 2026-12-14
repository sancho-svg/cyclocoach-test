import {inspectLocalFit,MAX_BYTES} from '../banc-r5-fit/fit-preview.mjs';
import {readFIT,records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {chooseWindows} from '../banc-r5-intervalles/intervals.mjs';
import {compareCadences} from '../banc-r5-cadences/cadences.mjs';
import {compareFineCadences} from '../banc-r7b-cadences-fines/cohorts.mjs';
import {POLICY} from '../banc-r7-cadences/repeatability.mjs';
import {quantizationEnvelope,reviewTimer} from '../banc-r7g-chrono/quantization.mjs';
import {summarizeHistory,diagnostic as historyDiagnostic} from '../banc-r7f-observations/history.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
export function conditionalGate(messages){
 const original=chooseWindows(messages),r=reviewTimer(messages);
 // Strict sessions remain in the baseline only. Refusals other than the two investigated categories remain excluded.
 const candidate=r.status==='conditional-candidate';
 if(original.mode!=='provisional-interior'&&!candidate)return {original,candidate:false,conditional:null};
 const q=quantizationEnvelope(messages);
 if(!q.compatible)return {original,candidate:false,conditional:null};
 // Internal adapter for existing read-only reducers, confined to this separate hypothetical scenario.
 return {original,candidate,conditional:{mode:'provisional-interior',strict:false,reason:'conditional-bin-model',windows:q.windows}};
}
const empty=()=>({coarse:[],fine:[],timers:[]});
function add(s,p,rows,gate,active){
 const eligible=p.kind==='road',windows=eligible?gate.windows:[];
 const common={crcVerified:p.crcVerified,eligible,mode:gate.mode,strictTimerVerified:gate.strict};
 s.coarse.push({preview:p,cadences:{...common,summary:compareCadences(rows,windows,p.timerSeconds,active)}});
 s.fine.push({preview:p,cadences:{...common,summary:compareFineCadences(rows,windows,p.timerSeconds,active)}});
 s.timers.push({mode:gate.mode,reason:gate.reason});
}
export function summarizeScenario(s,{active=()=>true}={}){
 const r=summarizeHistory(s.coarse,s.fine,s.timers,{active}),d=historyDiagnostic(r);
 return {files:d.files,filesWithCoarseObservations:s.coarse.filter(x=>x.cadences.summary.acceptedSeconds>0).length,filesWithFineObservations:s.fine.filter(x=>x.cadences.summary.acceptedSeconds>0).length,coarseCandidates:d.audit.overview.coarseCandidates,coarseDisplayable:d.audit.overview.coarseDisplayable,fineCandidates:d.audit.overview.fineCandidates,fineDisplayable:d.audit.overview.fineDisplayable,independent:d.independent};
}
export function result(b,c,p){
 check(c.files<=p.files&&p.files<=b.files,'Scénarios incohérents');
 return {schema:'R7H-conditional-observations-v1',baseline:b,candidatesOnly:c,conditionalPool:p,poolIncludesOnlyRecheckedProvisionalAndCandidates:true,clockPromotionAuthorized:false,learningEligible:false,gridChangeAuthorized:false,persisted:false};
}
export async function inspectFiles(files,{active=()=>true}={}){
 const selected=Array.from(files??[]);
 check(selected.length>=1&&selected.length<=POLICY.maxFiles&&selected.every(f=>Number.isSafeInteger(f?.size)&&f.size>=14&&f.size<=MAX_BYTES&&typeof f.arrayBuffer==='function')&&selected.reduce((n,f)=>n+f.size,0)<=POLICY.maxBatchBytes,'Lot FIT hors périmètre');
 const guard=()=>check(active(),'Interruption'),baseline=empty(),candidates=empty(),pool=empty(),seen=new Set(),periods=[];
 for(const f of selected){
  guard();const b=await f.arrayBuffer();guard();check(b instanceof ArrayBuffer&&b.byteLength===f.size,'Taille incohérente');
  const raw=new Uint8Array(b),p=await inspectLocalFit(raw,{active});guard();
  check(p.crcVerified===true&&!seen.has(p.sha256),'FIT dupliqué ou non vérifié');seen.add(p.sha256);periods.push([p.startMs,p.endMs]);
  const m=readFIT(raw.buffer),rows=records(m),g=p.kind==='road'?conditionalGate(m):{original:chooseWindows(m),candidate:false,conditional:null};
  add(baseline,p,rows,g.original,active);
  if(g.conditional){add(pool,p,rows,g.conditional,active);if(g.candidate)add(candidates,p,rows,g.conditional,active);}
 }
 periods.sort((a,b)=>a[0]-b[0]);check(periods.every((p,i)=>!i||p[0]>=periods[i-1][1]),'Sessions superposées');
 const report=result(summarizeScenario(baseline,{active}),summarizeScenario(candidates,{active}),summarizeScenario(pool,{active}));guard();return report;
}
export const diagnostic=r=>r;
export const lines=r=>JSON.stringify(r,null,2)+'\nLes scénarios conditionnels ne sont pas des chronomètres requalifiés. Aucun résultat sportif exporté, aucune modification de grille.';
