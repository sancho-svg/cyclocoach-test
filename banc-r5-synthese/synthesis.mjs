// R5 integrated read-only report; no pooling, prescription or route equivalence claim.
import {MAX_BYTES} from '../banc-r5-fit/fit-preview.mjs';
import {describeGlobal} from '../banc-r5-bilan/global.mjs';
import {inspectIntervals} from '../banc-r5-intervalles/intervals.mjs';
import {inspectSlopes} from '../banc-r5-pentes/slopes.mjs';
import {inspectCadences} from '../banc-r5-cadences/cadences.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
export async function synthesize(files,{active=()=>true}={}){
 const guard=()=>check(active(),'Interruption');guard();
 check(Array.isArray(files)&&files.length>=1&&files.length<=2&&files.every(b=>b instanceof Uint8Array&&b.length>=14&&b.length<=MAX_BYTES),'Un ou deux FIT de 8 Mio maximum');
 const inputs=files.map(b=>b.slice()),reports=[];
 for(const b of inputs){guard();const g=await describeGlobal(b,{active});const i=await inspectIntervals(b,{active}),s=await inspectSlopes(b,{active}),c=await inspectCadences(b,{active});
  check(i.mode===s.mode&&i.mode===c.mode&&i.strictTimerVerified===s.strictTimerVerified&&i.strictTimerVerified===c.strictTimerVerified&&g.observed.timerVerified===i.strictTimerVerified,'Modes temporels divergents');
  check(s.summary.seconds<=i.observed.seconds&&c.summary.geometrySeconds===s.summary.seconds&&c.summary.acceptedSeconds<=s.summary.seconds,'Couvertures incohérentes');
  check([g,i,s,c].every(x=>!x.persisted&&!x.learningEligible&&!x.associationAuthorized&&!x.phaseAttributionAuthorized&&x.officialScore===null),'Périmètre incompatible');
  reports.push({preview:g.preview,declared:g.declared,intervals:i,slopes:s.summary,cadences:c.summary,roadEligible:s.eligible});guard();
 }
 reports.sort((a,b)=>a.preview.startMs-b.preview.startMs);
 let comparison=null;
 if(reports.length===2){const [a,b]=reports;check(a.preview.sha256!==b.preview.sha256,'FIT identiques');check(a.preview.endMs<=b.preview.startMs,'Sessions temporellement superposées');
  const compatible=a.roadEligible&&b.roadEligible&&a.intervals.mode===b.intervals.mode&&a.intervals.mode!=='declared-only';
  const common=compatible?a.cadences.groups.flatMap(x=>{const y=b.cadences.groups.find(y=>y.slope===x.slope&&y.cadence===x.cadence);return y?[{slope:x.slope,cadence:x.cadence,before:x,after:y,sampleSufficient:x.sampleSufficientForDisplay&&y.sampleSufficientForDisplay}]:[]}):[];
  comparison={compatible,common,routeEquivalenceProven:false,progressionProven:false};
 }
 guard();return {schema:'R5-synthese-v1',reports,comparison,persisted:false,associationAuthorized:false,phaseAttributionAuthorized:false,officialScore:null,learningEligible:false,optimalCadence:null};
}
export function diagnostic(v){return {ok:true,files:v.reports.length,allCrcVerified:v.reports.every(r=>r.preview.crcVerified),modes:v.reports.map(r=>r.intervals.mode),allRoadEligible:v.reports.every(r=>r.roadEligible),observationsAvailable:v.reports.every(r=>r.intervals.observed.seconds>0),comparisonAvailable:!!v.comparison?.common.length,routeEquivalenceProven:false,progressionProven:false,persisted:v.persisted,associationAuthorized:v.associationAuthorized,phaseAttributionAuthorized:v.phaseAttributionAuthorized,learningEligible:v.learningEligible};}
