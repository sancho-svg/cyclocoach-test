import {partitionHeart} from '../banc-r10i-local-load/partition.mjs';
import {allocateTimer,summarizeCoverage} from './coverage.mjs';
function runNewTests(){
 const p={rest:50,threshold:150,max:180},epoch=631065600000,start=(Date.parse('2026-12-13T22:59:58Z')-epoch)/1000;
 const make=(s=start,hrs=[115,115,115,115,115],mode='strict',windows=[[s,s+hrs.length-1]],timer=(hrs.length-1)*1000)=>({m:[{global:18,fields:{2:s,7:(hrs.length-1)*1000,8:timer}},...hrs.map((hr,i)=>({global:20,fields:{253:s+i,3:hr}}))],gate:{mode,windows}});
 const get=(x=make())=>{const partition=partitionHeart(x.m,x.gate,true,p),reference={day:partition.day,result:partition.result};return {id:'1',kind:'road',mode:x.gate.mode,partition,reference,timer:allocateTimer(x.m,x.gate,partition)}};
 const inv=e=>({zone:'Europe/Paris',activities:1,rows:Array.from({length:43},(_,i)=>{const date=new Date(Date.parse('2026-12-15T00:00:00Z')+(i-42)*86400000).toISOString().slice(0,10);return {date,overlaps:e.timer.days.some(d=>d.date===date)?1:0,status:'unknown',dayClosed:false}})});
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 check('Deux jours : durée exacte deux secondes de chaque côté',()=>get().timer.days.every(x=>x.timerMs===2000));
 check('Fin à minuit : une seule journée',()=>get(make(start,[115,115,115])).timer.days.length===1);
 check('Pause : chronomètre conservé sans temps arrêté',()=>{let e=get(make(start,[115,115,115,115,115],'strict',[[start,start+1],[start+3,start+4]],2000));return e.timer.exact&&e.timer.days.every(x=>x.timerMs===1000)});
 check('Chronomètre incomplet à cheval sur minuit : inconnu',()=>{let e=get(make(start,[115,115,115,115,115],'strict',[[start,start+1]]));return !e.timer.exact&&e.timer.days.every(x=>x.timerMs===null)});
 check('Mode provisoire traversant minuit : pas de promotion',()=>!get(make(start,[115,115,115,115,115],'provisional-interior')).timer.exact);
 check('Durée déclarée sur un jour sans mesures : connue, couverture zéro',()=>{let e=get(make(start,[115,115,115],'declared-only',[])),r=summarizeCoverage([e],inv(e),p);return r.rows[40].coverageGroups['road/declared-only'].coverage===0&&!r.rows[40].integralStrict});
 check('FC manquante : couverture calculée, sans extrapolation',()=>{let e=get(make(start,[115,undefined,115,115,115])),r=summarizeCoverage([e],inv(e),p);return r.rows[40].coverageGroups['road/strict'].coverage===0&&r.rows[41].coverageGroups['road/strict'].coverage===100});
 check('Journée sans séance : couverture inconnue, pas de repos déduit',()=>{let e=get(),r=summarizeCoverage([e],inv(e),p);return !r.rows[0].timerKnown&&!r.rows[0].integralStrict&&r.confirmedDays===0});
 check('Charges et chronomètre complets : admissibilité technique uniquement',()=>{let e=get(),r=summarizeCoverage([e],inv(e),p);return r.rows[40].integralStrict&&r.rows[41].integralStrict&&!r.activePrescription});
 check('Mesure hors durée locale refusée',()=>{let x=make(),e=get(x);e.partition.parts[0].observedSeconds=3;return reject(()=>allocateTimer(x.m,x.gate,e.partition))});
 check('Somme chronomètre modifiée refusée',()=>{let e=get();e.timer.days[0].timerMs++;return reject(()=>summarizeCoverage([e],inv(e),p))});
 check('Inventaire divergent refusé',()=>{let e=get(),i=inv(e);i.rows[40].overlaps=0;return reject(()=>summarizeCoverage([e],i,p))});
 check('Heure été : frontière à 22 h UTC',()=>{let s=(Date.parse('2026-07-14T21:59:59Z')-epoch)/1000,e=get(make(s,[115,115,115]));return e.timer.days[0].date==='2026-07-14'&&e.timer.days[1].date==='2026-07-15'});
 check('Jour chevauché mais uniquement en pause : zéro timer, pas de couverture inventée',()=>{let e=get(make(start,[115,115,115,115,115],'strict',[[start,start+2]],2000)),r=summarizeCoverage([e],inv(e),p);return r.rows[41].coverageGroups['road/strict'].timerMs===0&&r.rows[41].coverageGroups['road/strict'].coverage===null});
 check('Charge observée conservée même si chronomètre local inconnu',()=>{let e=get(make(start,[115,115,115,115,115],'strict',[[start,start+1],[start+3,start+4]],3000)),r=summarizeCoverage([e],inv(e),p);return r.rows[40].coverageGroups['road/strict'].coverage===null&&r.rows[40].coverageGroups['road/strict'].equivalentMinutes===1/120});
 check('Aucune mutation des entrées',()=>{let e=get(),i=inv(e),before=JSON.stringify([e,i]);summarizeCoverage([e],i,p);return JSON.stringify([e,i])===before});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export {runNewTests};
