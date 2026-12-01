// H6-G3D2.1 : lecture pure, temps chronomètre FIT, aucune mutation.
import {readFIT,records} from './d57-fit.mjs';
import {score} from './h6g3d-score.mjs';
const finite=Number.isFinite, fail=(ok,msg)=>{if(!ok)throw Error(msg)};
const sum=a=>a.reduce((s,x)=>s+x,0), epoch=631065600;
const validHR=x=>finite(x)&&x>=35&&x<=220;
const validCad=x=>finite(x)&&x>0&&x<=200;
const overlap=(a,b,c,d)=>Math.max(0,Math.min(b,d)-Math.max(a,c));
export function timeline(messages){
 const ss=messages.filter(m=>m.global===18);fail(ss.length===1,'Une seule session FIT est nécessaire.');
 const s=ss[0].fields,start=s[2],seconds=s[8]/1000,elapsed=s[7]/1000;
 fail(finite(start)&&finite(seconds)&&seconds>0&&finite(elapsed)&&elapsed>=seconds-.001&&elapsed<=86400,'Durées FIT invalides.');
 const end=start+elapsed;
 const r=records(messages);fail(r.length>=2&&r.every((x,i)=>finite(x.time)&&(!i||x.time>=r[i-1].time)),'Relevés temporels absents ou non ordonnés.');
 // Timer event 0; start 0, stop 1, stop_all 4, stop_disable 8, stop_disable_all 9.
 const ev=messages.filter(m=>m.global===21&&m.fields[0]===0).map(m=>({t:m.fields[253],k:m.fields[1]}));
 let spans=[],source='';
 if(!ev.length){fail(Math.abs(elapsed-seconds)<=.001,'Pauses non localisables : événements chronomètre absents.');spans=[[start,end]];source='Durée écoulée égale au chronomètre, sans événement timer';}
 else {
  fail(ev.every((x,i)=>finite(x.t)&&x.t>=start-1&&x.t<=end+1&&(!i||x.t>=ev[i-1].t)&&[0,1,4,8,9].includes(x.k)),'Événements chronomètre incompatibles.');
  let open=null;for(const x of ev){const t=Math.max(start,Math.min(end,x.t));if(x.k===0){fail(open===null,'Démarrages chronomètre superposés.');open=t;}else{fail(open!==null,'Arrêt sans démarrage connu.');if(t>open)spans.push([open,t]);open=null;}}
  fail(open===null,'Arrêt final du chronomètre manquant.');source='Événements chronomètre FIT';
 }
 const measured=sum(spans.map(([a,b])=>b-a));
 // Les horodatages timer sont à la seconde. Une durée active peut différer de
 // moins d'une seconde par intervalle (si les deux bornes sont quantifiées).
 // Marge pilote bornée : diagnostic seulement au-delà de la tolérance de notation.
 const gap=measured-seconds, tolerance=ev.length?Math.max(1,Math.min(10,spans.length+.01,seconds*.01)):1;
 fail(measured>0&&Math.abs(gap)<=tolerance+1e-9,`Chronomètre reconstruit incompatible : écart ${gap.toFixed(2)} s, marge diagnostic ${tolerance.toFixed(2)} s.`);
 const diagnosticOnly=Math.abs(gap)>1+1e-9;
 // Un écart de quantification n'est jamais rempli avec des valeurs de capteur.
 const duration=Math.max(seconds,measured);let offset=0;const intervals=[];
 for(const [a,b] of spans){for(let i=1;i<r.length;i++){const p=r[i-1],q=r[i],dt=q.time-p.time;if(dt<=0||dt>5||p.time<a||q.time>b)continue;intervals.push({a:offset+p.time-a,b:offset+q.time-a,hr:validHR(q.hr)?q.hr:null,cadence:validCad(q.cadence)?q.cadence:null});}offset+=b-a;}
 return {source,start:new Date((start+epoch)*1000).toISOString(),seconds,duration,elapsed,measured,gap,tolerance,diagnosticOnly,activeSpans:spans.length,intervals,records:r.length};
}
export function extract(t,plan=null){
 const actual=t.duration;let definitions;
 if(plan){fail(Array.isArray(plan.A?.blocks)&&plan.A.blocks.length>0&&finite(plan.A.minutes)&&plan.A.minutes>0,'Phases prescrites absentes.');fail(plan.A.blocks.every(b=>finite(b.minutes)&&b.minutes>0&&Array.isArray(b.hr)&&b.hr.length===2&&b.hr.every(finite)&&b.hr[0]<=b.hr[1])&&Math.abs(sum(plan.A.blocks.map(b=>b.minutes))-plan.A.minutes)<.001,'Phases ou cibles prescrites invalides.');definitions=plan.A.blocks;}
 else definitions=[{name:'Séance entière (sans prescription applicable)',minutes:actual/60,hr:null}];
 let offset=0;const phases=definitions.map((p,i)=>{const a=offset;offset+=p.minutes*60;const b=i===definitions.length-1?Math.max(offset,actual):offset;return {name:p.name,target:p.hr,a:Math.min(a,actual),b:Math.min(b,actual),seconds:Math.max(0,Math.min(b,actual)-Math.min(a,actual)),hrValid:0,cadValid:0,inRange:0,below:0,above:0,hrSum:0};});
 for(const x of t.intervals)for(const p of phases){const dt=overlap(x.a,x.b,p.a,p.b);if(!dt)continue;if(x.hr!==null){p.hrValid+=dt;p.hrSum+=x.hr*dt;if(p.target){if(x.hr<p.target[0])p.below+=dt;else if(x.hr>p.target[1])p.above+=dt;else p.inRange+=dt;}}if(x.cadence!==null)p.cadValid+=dt;}
 return phases.map(p=>({...p,hrMean:p.hrValid?p.hrSum/p.hrValid:null,hrCoverage:p.seconds?p.hrValid/p.seconds:null,cadCoverage:p.seconds?p.cadValid/p.seconds:null}));
}
export function inspect(buffer,plan=null){const t=timeline(readFIT(buffer));const phases=extract(t,plan);return {source:t.source,start:t.start,seconds:t.seconds,elapsed:t.elapsed,reconstructed:t.measured,timerGapSeconds:t.gap,timerToleranceSeconds:t.tolerance,activeSpans:t.activeSpans,diagnosticOnly:t.diagnosticOnly,scoredSeconds:t.duration,records:t.records,phases};}
export function pilotScore(result,plan){if(!plan)return {score:null,reason:'Aucune prescription confirmée et associée.'};if(result.diagnosticOnly||Math.abs((result.reconstructed??result.scoredSeconds)-result.seconds)>1+1e-9)return {score:null,reason:'Écart chronomètre supérieur à 1 s : diagnostic seulement, notation suspendue.'};return score({confirmed:true,associated:true,type:plan.type,plannedSeconds:plan.A.minutes*60,actualSeconds:result.seconds,phases:result.phases,cadence:null});}
