import {reviewLoadEvidence} from './evidence.mjs';
export function runTests(){
 const checks=[],test=(name,fn)=>{try{checks.push({name,ok:fn()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const now=Date.parse('2026-12-16T12:00:00Z'),end=Date.parse('2026-12-16T00:00:00Z'),DAY=86400000,feel={fatigue:'low',legs:'fresh',sleep:'good',stress:'low',health:'usual'};
 function fixture(load=i=>20,missing=[],width=0,strictWidth=width,todayRecorded=0){
 const rows=Array.from({length:43},(_,i)=>{const closed=i<42&&!missing.includes(i),v=load(i);return {date:new Date(end+(i-42)*DAY).toISOString().slice(0,10),status:i===42?'today-open':!closed?'unknown':v?'confirmed-bounded':'confirmed-no-cycling',closed,recordedSessions:i===42?todayRecorded:v?1:0,lower:closed?v:null,upper:closed?v+(v?width:0):null,strictLower:closed?Math.max(0,v-(v?strictWidth:0)):null,strictUpper:closed?v+(v?strictWidth:0):null}});
 const periods=Object.fromEntries([['recent',7,0],['medium',28,0],['long',42,0],['previous35',35,7]].map(([k,n,o])=>{const s=rows.slice(42-o-n,42-o),confirmedDays=s.filter(r=>r.closed).length,mean=x=>confirmedDays===n?s.reduce((a,r)=>a+r[x],0)/n:null;return [k,{days:n,confirmedDays,recordedDays:s.filter(r=>r.recordedSessions).length,meanLower:mean('lower'),meanUpper:mean('upper'),recordedLower:0,recordedUpper:10000}]}));
 const a=periods.recent,b=periods.previous35,lo=a.meanLower===null||b.meanUpper===null?null:a.meanLower-b.meanUpper,hi=a.meanUpper===null||b.meanLower===null?null:a.meanUpper-b.meanLower;
 const dir=lo===null?'unknown':lo>1e-8?'higher':hi< -1e-8?'lower':Math.abs(lo)<1e-8&&Math.abs(hi)<1e-8?'equal':'overlap';
 return {schema:'R10N-local-trends-v1',zone:'Europe/Paris',modelConditional:true,cyclingOnly:true,imputed:false,activePrescription:false,confirmedDays:rows.filter(r=>r.closed).length,rows,periods,comparison35:{direction:dir,differenceLower:lo,differenceUpper:hi}};
 }
 const run=(trend=fixture(),f=feel,mode='simulation')=>reviewLoadEvidence({mode,trend,feel:f,now}),near=(a,b)=>Math.abs(a-b)<1e-7,reject=f=>{try{f();return false}catch{return true}};
 test('charge constante : moyennes pondérées exactes',()=>{const r=run();return near(r.recentLoad.strict.lower,20)&&near(r.backgroundLoad.strict.upper,20)&&r.balance.direction==='equal'&&r.change.direction==='equal'});
 test('augmentation récente détectée sans score physiologique',()=>{const r=run(fixture(i=>i>=35?60:20));return r.relative.direction==='higher'&&r.change.direction==='higher'&&r.signal==='review-load-increase'&&!r.fatigueEstimated});
 test('baisse récente n’est pas preuve de récupération',()=>{const r=run(fixture(i=>i>=35?10:50));return r.relative.direction==='lower'&&!r.recoveryEstimated&&!r.exerciseClearance});
 test('journée inconnue jamais imputée à zéro',()=>{const r=run(fixture(()=>20,[40]));return r.recentLoad.strict.lower===null&&r.relative.direction==='unknown'&&r.caution==='insufficient-context'});
 test('historique ancien incomplet conserve charge récente',()=>{const r=run(fixture(()=>20,[0]));return r.recentLoad.strict.complete&&!r.backgroundLoad.strict.complete&&r.relative.direction==='unknown'});
 test('repos cycliste confirmé seulement donne zéro',()=>{const r=run(fixture(()=>0));return r.recentLoad.strict.lower===0&&r.backgroundLoad.strict.upper===0&&!r.fitnessEstimated});
 test('borne conditionnelle ne devient pas preuve stricte',()=>{const r=run(fixture(i=>i>=35?30:20,[],0,25));return r.relative.direction==='uncertain-model-dependent'&&r.relative.strict.lower<0});
 test('différence 7/42 tient compte de la dépendance des fenêtres',()=>{const r=run(fixture(()=>20,[],5,5));return r.balance.strict.lower<0&&r.balance.strict.upper>0&&r.balance.strict.upper<10});
 test('symptômes prioritaires sur charge faible',()=>run(fixture(()=>0),{...feel,health:'warning'}).caution==='stop-and-seek-medical-help');
 test('fatigue déclarée prioritaire sur baisse',()=>run(fixture(i=>i>=35?0:30),{...feel,fatigue:'high'}).caution==='defer-intensity-review');
 test('ressenti manquant ne présume pas récupération',()=>run(fixture(),{...feel,sleep:'unknown'}).caution==='insufficient-context');
 test('date incohérente refusée',()=>{const f=fixture();f.rows[0].date='2026-01-01';return reject(()=>run(f))});
 test('bornes ou résumé incohérents refusés',()=>{const f=fixture();f.rows[10].lower=-1;const g=fixture();g.periods.recent.meanUpper=1;return reject(()=>run(f))&&reject(()=>run(g))});
 test('aujourd’hui exclu de la charge historique, signal séparé',()=>{const r=run(fixture(i=>i===42?1000:20,[],0,0,1));return r.coverage.todayExcluded&&r.coverage.todayRecorded===1&&near(r.backgroundLoad.strict.lower,20)&&r.caution==='review-before-intensity'});
 test('lecture seule, simulation exclusivement',()=>{const f=fixture(),b=JSON.stringify(f),r=run(f);return b===JSON.stringify(f)&&!r.activePrescription&&!r.personalFeelingsExported&&reject(()=>run(f,feel,'live'))});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
