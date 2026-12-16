import {reviewAttendance,publicSummary} from './attendance.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const now=Date.parse('2026-12-16T12:00:00Z'),DAY=86400000,date=i=>new Date(now-i*DAY).toISOString().slice(0,10);
 const plan=(kind='coach-rest',i=1)=>({date:date(i),kind,planId:'p'+i,source:'simulation-fixture',effectiveBeforeActivity:true,finalized:true});
 const outcome=(state='completed',i=1)=>({date:date(i),planId:'p'+i,state,source:'simulation-fixture',associationVerified:true,activityId:state==='not-completed'?null:'fit'+i});
 const make=(kind='coach-rest')=>({mode:'simulation',now,trend:{schema:'R10N-local-trends-v1',cyclingOnly:true,imputed:false,rows:Array.from({length:43},(_,i)=>({date:date(42-i),closed:i<42,recordedSessions:0}))},decisions:[plan(kind)],outcomes:[]});
 const run=(a=make())=>reviewAttendance(a),reject=f=>{try{f();return false}catch{return true}};
 test('repos prescrit exclu du dénominateur des entraînements',()=>{const r=run();return r.counters.restRecommended===1&&r.eligibleWorkoutOutcomes===0&&!r.rows[0].countsAsMissedWorkout});
 test('absence de vélo confirmée ne prouve pas récupération',()=>{const r=run();return r.counters.restWithNoCyclingConfirmed===1&&!r.rows[0].physiologicalRestProven&&!r.recoveryEstimated});
 test('absence de fichier sans clôture ne confirme pas repos',()=>{const a=make();a.trend.rows[41].closed=false;return run(a).counters.restUnverified===1});
 test('sortie libre un jour de repos demande examen, pas entraînement manqué',()=>{const a=make();a.trend.rows[41].recordedSessions=1;const r=run(a);return r.counters.cyclingOnRestDay===1&&!r.rows[0].countsAsMissedWorkout});
 test('récupération active distincte du repos complet',()=>{const a=make('active-recovery');a.trend.rows[41].recordedSessions=1;a.outcomes=[outcome()];const r=run(a);return r.counters.activeRecoveryCompleted===1&&r.counters.restRecommended===0&&r.eligibleWorkoutOutcomes===0});
 test('entraînement lié et confirmé évalué séparément',()=>{const a=make('workout');a.trend.rows[41].recordedSessions=1;a.outcomes=[outcome()];const r=run(a);return r.counters.workoutCompleted===1&&r.eligibleWorkoutOutcomes===1});
 test('séance écourtée non assimilée à absence',()=>{const a=make('workout');a.trend.rows[41].recordedSessions=1;a.outcomes=[outcome('partial')];return run(a).counters.workoutPartial===1&&!run(a).rows[0].countsAsMissedWorkout});
 test('absence de lien FIT ne prouve pas séance manquée',()=>run(make('workout')).counters.workoutUnverified===1);
 test('séance manquée seulement si absence confirmée et résultat qualifié',()=>{const a=make('workout');a.outcomes=[outcome('not-completed')];return run(a).rows[0].countsAsMissedWorkout});
 test('sortie enregistrée contredit absence, résultat non évaluable',()=>{const a=make('workout');a.trend.rows[41].recordedSessions=1;a.outcomes=[outcome('not-completed')];return run(a).counters.workoutUnverified===1});
 test('jours non sélectionnés, indisponibles, reportés non pénalisés',()=>{const a=make();a.decisions=['not-selected','unavailable','deferred','review-required'].map((k,i)=>plan(k,i+1));const r=run(a);return r.eligibleWorkoutOutcomes===0&&r.rows.every(x=>!x.countsAsMissedWorkout)});
 test('réservation provisoire ne devient pas prescription manquée',()=>{const a=make('workout');a.decisions[0].finalized=false;return run(a).counters.provisional===1&&run(a).eligibleWorkoutOutcomes===0});
 test('modification rétrospective non qualifiée refusée',()=>{const a=make();a.decisions[0].effectiveBeforeActivity=false;return reject(()=>run(a))});
 test('double comptage d’un FIT refusé',()=>{const a=make('workout');a.decisions.push(plan('workout',2));a.outcomes=[outcome(),{...outcome('completed',2),activityId:'fit1'}];return reject(()=>run(a))});
 test('jour en cours non noté',()=>{const a=make();a.decisions=[plan('workout',0)];return reject(()=>run(a))});
 test('lecture seule, résumé sans dates ni valeurs',()=>{const a=make(),s=JSON.stringify(a),r=run(a);return s===JSON.stringify(a)&&!JSON.stringify(publicSummary(r)).includes(date(1))&&r.score===null&&!r.persisted});
 test('mode réel refusé',()=>reject(()=>run({...make(),mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
