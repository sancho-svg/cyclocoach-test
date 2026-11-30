import {sessionTotals} from './d57-session-totals.mjs';
import {recoveryOverview} from './d57-session-recovery.mjs';
import {sessionPrescription} from './d57-session-coach.mjs';
import {demoRows} from './d57-pair-links.mjs';
export function demoData(){const rows=demoRows().slice(0,2),limits=[.6,.7,.8,.9,.95,1].map(x=>Math.round(55+x*117));rows.forEach((r,i)=>r.report.cardiac={validSeconds:4500,coverage:1,aboveMaxSeconds:0,zones:limits.map((upper,j)=>({upper,lower:j?limits[j-1]+1:0,seconds:j===(i?3:2)?4500:0}))});return rows;}
export function overview(rows,links,now){const profile={rest:55,max:172,threshold:158};const t=sessionTotals(rows,links),r=recoveryOverview(rows,links,profile,now),p=sessionPrescription(rows,links,{profile,now,minutes:120,fatigue:2});return {fichiers:t.fileCount,seances:t.sessionCount,rapprochements:t.pairCount,km:t.global.km,minutes:t.global.seconds===null?null:t.global.seconds/60,deniveles:t.elevation,periodes:t.periods,recuperation:r,prescription:{type:p.type,minutes:p.A?.minutes,reasons:p.reasons}};}
