import {summarize,empty,change} from '../banc-r10s-wellbeing-journal/journal.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {trainingContext} from '../banc-r10r-training-context/context.mjs';
function recurrent(j,now){
 const s=summarize(j,now),p=s.periods[0],items=[['fatigue','high'],['legs','heavy'],['legs','pain'],['sleep','poor'],['stress','high'],['health','unwell'],['health','warning']].map(([key,value])=>({key,value,count:p.fields[key].counts[value],known:p.fields[key].known}));
 return {days:7,daysRecorded:p.daysRecorded,items,repeat:items.filter(x=>x.count>=2),clinicalThreshold:false,currentStateInferred:false};
}
function previewCoach(t,j,now,input){
 const ck=(v,m)=>{if(!v)throw Error(m)};
 ck(t?.rows?.[42]?.date===localDay(now)&&input&&['general','endurance','cadence'].includes(input.goal)&&['road','indoor','unknown'].includes(input.environment)&&['safe','unsafe','unknown'].includes(input.weather)&&typeof input.confirmedNow==='boolean','Contexte invalide');
 const unknown={fatigue:'unknown',legs:'unknown',sleep:'unknown',stress:'unknown',health:'unknown'},c=trainingContext(t,input.confirmedNow?input.feel:unknown),r=recurrent(j,now);
 let candidate,reason;
 if(c.caution==='stop-and-seek-medical-help'){candidate='stop';reason='Symptôme préoccupant déclaré : ne pas s’entraîner et solliciter une aide médicale adaptée.'}
 else if(c.caution==='defer-intensity-review'){candidate='rest';reason='Douleur, maladie ou fatigue élevée déclarée : reporter l’effort et réévaluer.'}
 else if(input.environment==='unknown'||(input.environment==='road'&&input.weather!=='safe')){candidate='unavailable';reason='Environnement ou météo non vérifiés : pas de proposition de roulage.'}
 else if(!input.confirmedNow||Object.values(c.feel).includes('unknown')){candidate='review';reason='Ressenti actuel incomplet : aucune séance validée.'}
 else if(r.repeat.some(x=>x.key==='health'||x.value==='pain')){candidate='review';reason='Des problèmes de santé ou douleurs ont été signalés plusieurs jours : réexaminer avant de proposer un effort.'}
 else if(r.repeat.length||c.caution!=='no-reported-alert'||c.feel.fatigue==='moderate'||c.feel.sleep==='average'||c.feel.stress==='moderate'){
 candidate='recovery';reason='Signaux récents ou charge incertaine : seule une option très facile est examinée, sans feu vert automatique.'}
 else {candidate=input.goal==='cadence'?'cadence':'endurance';reason='Objectif déclaré et aucun signal de prudence recensé ; option facile à examiner.'}
 return {candidate,reason,repeated:r.repeat,sourceIds:['SAW2016','BOURDON2017','IOC2016'],provisional:true,requiresReview:true,activePrescription:false,fitnessEstimated:false,fatigueEstimated:false,recoveryEstimated:false,minutes:null};
}
function calendarSelection(inv,dates,explicit){
 if(explicit!==true||inv?.zone!=='Europe/Paris'||!Array.isArray(inv.rows)||inv.rows.length!==43||!Array.isArray(dates)||dates.length>42||new Set(dates).size!==dates.length)throw Error('Confirmation invalide');
 const allowed=new Set(inv.rows.slice(0,42).map(r=>r.date));
 if(dates.some(d=>!allowed.has(d)))throw Error('Journée non confirmable');
 return [...dates].sort();
}
function runGroupTests(){
 const now=Date.parse('2026-12-15T12:00:00Z'),date=localDay(now),rows=Array.from({length:43},(_,i)=>({date:new Date(Date.parse(date+'T00:00:00Z')+(i-42)*86400000).toISOString().slice(0,10),status:i===42?'today-open':'confirmed-no-cycling',closed:i!==42,recordedSessions:0}));
 const t={schema:'R10N-local-trends-v1',zone:'Europe/Paris',cyclingOnly:true,modelConditional:true,imputed:false,activePrescription:false,confirmedDays:42,rows,periods:Object.fromEntries([['recent',7],['medium',28],['long',42],['previous35',35]].map(([k,n])=>[k,{days:n,confirmedDays:n,recordedDays:0,meanLower:0,meanUpper:0,recordedLower:null,recordedUpper:null}])),comparison35:{direction:'equal',differenceLower:0,differenceUpper:0}};
 const feel={fatigue:'low',legs:'fresh',sleep:'good',stress:'low',health:'usual'},j=empty(),input={goal:'cadence',environment:'road',weather:'safe',confirmedNow:true,feel},get=(x={},journal=j,trend=t)=>previewCoach(trend,journal,now,{...input,...x}),checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const history=()=>{let a=j;for(const n of [2,1]){const at=now-n*86400000;a=change(a,{action:'save',date:localDay(at),expectedRevision:a.revision,explicit:true,feel:{...feel,fatigue:'high'}},at)}return a};
 check('Aucune répétition inventée à partir du journal vide',()=>recurrent(j,now).repeat.length===0);
 check('Deux observations distinctes recensées, non diagnostic',()=>{let r=recurrent(history(),now);return r.repeat.length===1&&r.repeat[0].count===2&&!r.clinicalThreshold});
 check('Ressenti favorable non confirmé : aucune séance',()=>get({confirmedNow:false}).candidate==='review');
 check('Alerte médicale prioritaire même météo inconnue',()=>get({environment:'unknown',feel:{...feel,health:'warning'}}).candidate==='stop');
 check('Douleur prioritaire',()=>get({feel:{...feel,legs:'pain'}}).candidate==='rest');
 check('Météo inconnue bloque route',()=>get({weather:'unknown'}).candidate==='unavailable');
 check('Météo dangereuse bloque route',()=>get({weather:'unsafe'}).candidate==='unavailable');
 check('Intérieur distinct des conditions extérieures',()=>get({environment:'indoor',weather:'unsafe'}).candidate==='cadence');
 check('Objectif cadence et endurance distingués',()=>get().candidate==='cadence'&&get({goal:'endurance'}).candidate==='endurance');
 check('Fatigue répétée : option réduite même ressenti actuel favorable',()=>get({},history()).candidate==='recovery');
 check('Fatigue modérée : prudence',()=>get({feel:{...feel,fatigue:'moderate'}}).candidate==='recovery');
 check('Charge inconnue : pas de conclusion de récupération',()=>{let a=JSON.parse(JSON.stringify(t));a.comparison35={direction:'unknown',differenceLower:null,differenceUpper:null};return get({},j,a).candidate==='recovery'});
 check('Aucune durée ni activation arbitraire',()=>{let r=get();return r.minutes===null&&!r.activePrescription&&!r.fitnessEstimated&&!r.fatigueEstimated&&!r.recoveryEstimated});
 check('Confirmation calendrier explicite et groupée',()=>calendarSelection(t,rows.slice(0,42).map(x=>x.date),true).length===42);
 check('Aujourd’hui, doublons et absence d’accord refusés',()=>reject(()=>calendarSelection(t,[date],true))&&reject(()=>calendarSelection(t,[rows[0].date,rows[0].date],true))&&reject(()=>calendarSelection(t,[],false)));
 check('Aucune modification de source',()=>{let a=history(),b=JSON.stringify([t,a,input]);previewCoach(t,a,now,input);return b===JSON.stringify([t,a,input])});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export {recurrent,previewCoach,calendarSelection,runGroupTests};
