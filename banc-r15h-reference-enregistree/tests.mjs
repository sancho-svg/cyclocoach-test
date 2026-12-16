import {recordedReference,publicSummary} from './reference.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const date=i=>new Date(Date.parse('2026-12-16T00:00:00Z')+(i-42)*86400000).toISOString().slice(0,10);
 const make=()=>{const rows=Array.from({length:43},(_,i)=>{const a=i%2===0;return {date:date(i),todayOpen:i===42,recordedSessions:a?1:0,strictLower:a?0:null,strictUpper:a?30:null,lower:a?(i>=35?20:10):null,upper:a?(i>=35?21:11):null}});return {conditional:{schema:'R10M-conditional-load-v1',strictUnchanged:true,calendarConfirmed:false,imputed:false,activePrescription:false,rows},inventory:{zone:'Europe/Paris',asOf:date(42),rows:rows.map(r=>({date:r.date,dayClosed:false,overlaps:r.recordedSessions}))},source:['a','b','c'].map(x=>x.repeat(64))}};
 const run=(a=make())=>recordedReference(a),reject=f=>{try{f();return false}catch{return true}};
 test('jours sans fichier ne diluent pas médiane',()=>run().windows.recent.conditional.medianLower===20);
 test('comparaison conditionnelle distincte du strict',()=>{const r=run();return r.comparison.strict==='overlap'&&r.comparison.conditional==='higher-recorded-median'&&r.signal==='review-conditional-observation'});
 test('aucun repos imputé ni moyenne complète',()=>{const r=run();return r.windows.long.daysWithoutRecordedCycling===21&&r.windows.long.completeDailyMean===null&&!r.restInferred});
 test('aujourd’hui exclu',()=>run().windows.long.recordedSessions===21);
 test('moins de trois journées : médiane indisponible',()=>{const a=make();for(const i of [36,38]){const r=a.conditional.rows[i];Object.assign(r,{recordedSessions:0,strictLower:null,strictUpper:null,lower:null,upper:null});a.inventory.rows[i].overlaps=0}return run(a).comparison.conditional==='insufficient'});
 test('borne haute inconnue non estimée',()=>{const a=make();a.conditional.rows[40].strictUpper=null;a.conditional.rows[40].upper=null;return run(a).windows.recent.conditional.medianUpper===null});
 test('hausse stricte possible sans calendrier complet',()=>{const a=make();for(const i of [36,38,40])Object.assign(a.conditional.rows[i],{strictLower:40,strictUpper:41,lower:40,upper:41});return run(a).signal==='review-recorded-load'&&run(a).calendarConfirmedDays===0});
 test('bornes inversées rejetées',()=>{const a=make();a.conditional.rows[40].strictUpper=-1;return reject(()=>run(a))});
 test('inventaire divergent rejeté',()=>{const a=make();a.inventory.rows[40].overlaps=0;return reject(()=>run(a))});
 test('aucune promotion ou autorisation',()=>{const r=run();return !r.conditionalPromoted&&!r.activePrescription&&!r.recoveryEstimated});
 test('résumé agrégé sans dates ni valeurs',()=>{const s=JSON.stringify(publicSummary(run()));return !s.includes('2026')&&!s.includes('median')&&!s.includes('Total')});
 test('lecture seule',()=>{const a=make(),s=JSON.stringify(a);run(a);return s===JSON.stringify(a)});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
