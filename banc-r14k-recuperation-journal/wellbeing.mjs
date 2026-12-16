// R14K — longitudinal self-reported recovery evidence, no physiological inference.
import {validate,summarize,KEYS} from '../banc-r10s-wellbeing-journal/journal.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const DAY=86400000,unknown=()=>Object.fromEntries(KEYS.map(k=>[k,'unknown']));
const adverse={fatigue:['high'],legs:['heavy','pain'],sleep:['poor'],stress:['high'],health:['unwell','warning']};
export const RULES=Object.freeze({recentDays:7,previousDays:21,reviewCount:2,maxCurrentAgeHours:12,experimental:true});
export function reviewWellbeing({mode,journal,now}={}){
 if(mode!=='simulation'||!Number.isSafeInteger(now)||now<0)throw Error('simulation-required');
 validate(journal);const s=summarize(journal,now),today=localDay(now),end=Date.parse(today+'T00:00:00Z');
 const recentStart=new Date(end-7*DAY).toISOString().slice(0,10),previousStart=new Date(end-28*DAY).toISOString().slice(0,10);
 const sample=(from,to,n)=>{const rows=journal.records.filter(r=>r.date>=from&&r.date<to);
  return {days:n,reportedDays:rows.length,fields:Object.fromEntries(KEYS.map(k=>[k,{known:rows.filter(r=>r.feel[k]!=='unknown').length,adverse:rows.filter(r=>adverse[k].includes(r.feel[k])).length}]))};
 };
 const recent=sample(recentStart,today,7),previous=sample(previousStart,recentStart,21);
 const current=s.today&&now-s.today.observedAt<=RULES.maxCurrentAgeHours*3600000;
 const feel=current?{...s.today.feel}:unknown();
 const repeated=KEYS.filter(k=>recent.fields[k].adverse>=RULES.reviewCount);
 // A historical warning requires review, not a claim that symptoms persist.
 const latestHealth=[...journal.records].reverse().find(r=>r.feel.health!=='unknown');
 const historicalWarningNeedsReview=!!(latestHealth&&latestHealth.feel.health==='warning'&&(!current||feel.health!=='warning'));
 const caution=feel.health==='warning'?'stop-and-seek-medical-help':historicalWarningNeedsReview||feel.health==='unwell'||feel.legs==='pain'||feel.fatigue==='high'?'defer-intensity-review':repeated.length||feel.legs==='heavy'||feel.sleep==='poor'||feel.stress==='high'?'review-before-intensity':KEYS.some(k=>feel[k]==='unknown')?'insufficient-context':'no-reported-alert';
 return {schema:'R14K-wellbeing-evidence-v1',feel,recent,previous,repeated,historicalWarningNeedsReview,currentObservation:current?'recent-today':s.today?'stale-today':'missing-today',caution,simulation:true,recoveryEstimated:false,fitnessEstimated:false,activePrescription:false,exerciseClearance:false};
}
export function publicSummary(r){
 return {schema:r.schema,currentObservation:r.currentObservation,recentReportedDays:r.recent.reportedDays,previousReportedDays:r.previous.reportedDays,simulation:true,privateValuesExported:false,recoveryEstimated:false,activePrescription:false};
}
