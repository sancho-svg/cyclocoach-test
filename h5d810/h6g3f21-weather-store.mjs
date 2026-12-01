export * from './h6g3f2-weather-store.mjs';
import {verifyRow,entry} from './h6g3f2-weather-store.mjs';
import {prepareFIT,fetchArchive,summarize} from './h6g3f21-weather.mjs';
export async function collect(row,id,date,{now=Date.now()/1000,fetcher,signal,onDiagnostic}={}){
 await verifyRow(row,id,date);const p=prepareFIT(row.buffer,now);
 if(Date.parse(date)/1000!==p.start||!Number.isFinite(row.report.summary?.seconds)||Math.abs(p.timerSeconds-row.report.summary.seconds)>1)throw Error('Résumé et FIT discordants.');
 if(onDiagnostic)onDiagnostic({periodes:p.activeSpans,ecart:p.timerGapSeconds,marge:p.timerToleranceSeconds});
 const a=await fetchArchive(p,{fetcher,signal});return entry(id,date,summarize(p,a),new Date().toISOString());
}
