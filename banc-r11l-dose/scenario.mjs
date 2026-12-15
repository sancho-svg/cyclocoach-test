// R11L — experimental duration scenarios, not validated physiological doses.
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {fromVerifiedGroup} from '../banc-r11i-durees/duration.mjs';
import {previewCoach} from '../banc-central/sport.mjs';
import {explainPreview} from '../banc-central/science-r10v.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)};
const CAPS=Object.freeze({recovery:30,cadence:60,endurance:90});
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
function validateReference(r,now){
 ck(r?.schema==='R11I-duration-reference-v1'&&r.asOf===localDay(now)&&r.source==='R10O-verified-catalog-tokens'&&r.timeBasis==='declared-FIT-timer-not-strict-reconstruction'&&r.activePrescription===false&&r.toleranceEstablished===false&&r.sampleIncompletePossible===true&&r.todayExcluded===true&&r.crossMidnightCountedOnce===true&&Array.isArray(r.windows)&&r.windows.length===3,'Référence non admissible');
 for(let i=0;i<3;i++){const w=r.windows[i],days=[7,28,42][i];ck(w.days===days&&int(w.confirmedDays,0,days)&&w.completeCalendar===(w.confirmedDays===days),'Fenêtre invalide');
 for(const k of ['road','indoor','virtual']){const v=w.byKind?.[k];ck(v&&int(v.sessions,0,20000)&&int(v.distinctDates,0,Math.min(v.sessions,days))&&(v.sessions===0)===(v.distinctDates===0),'Effectifs invalides');
 const positive=x=>Number.isFinite(x)&&x>0&&x<=1440;
 if(v.sessions===0)ck(v.medianDeclaredMinutes===null&&v.minDeclaredMinutes===null&&v.maxDeclaredMinutes===null&&v.totalDeclaredMinutes===null,'Durée sans séance');
 else{ck(positive(v.minDeclaredMinutes)&&positive(v.maxDeclaredMinutes)&&v.minDeclaredMinutes<=v.maxDeclaredMinutes&&Number.isFinite(v.totalDeclaredMinutes)&&v.totalDeclaredMinutes>=v.minDeclaredMinutes*v.sessions-1e-6&&v.totalDeclaredMinutes<=v.maxDeclaredMinutes*v.sessions+1e-6,'Durées invalides');ck(v.distinctDates>=3?positive(v.medianDeclaredMinutes)&&v.medianDeclaredMinutes>=v.minDeclaredMinutes&&v.medianDeclaredMinutes<=v.maxDeclaredMinutes:v.medianDeclaredMinutes===null,'Médiane invalide')}
 if(i>0){const prev=r.windows[i-1].byKind[k];ck(v.sessions>=prev.sessions&&v.distinctDates>=prev.distinctDates,'Fenêtres non emboîtées');if(prev.sessions)ck(v.minDeclaredMinutes<=prev.minDeclaredMinutes&&v.maxDeclaredMinutes>=prev.maxDeclaredMinutes&&v.totalDeclaredMinutes>=prev.totalDeclaredMinutes-1e-6,'Durées non emboîtées')}
 }}
 return r;
}
export function durationScenario(p,reference,environment,todaySessions,now){
 explainPreview(p);ck(['road','indoor','unknown'].includes(environment)&&int(todaySessions,0,20000),'Contexte invalide');
 const base={schema:'R11L-duration-scenario-v1',candidate:p.candidate,environment,scenarioMinutes:null,referenceWindows:[],phases:[],experimental:true,engineeringCapsNotClinical:true,toleranceEstablished:false,fitnessEstimated:false,recoveryEstimated:false,requiresReview:true,activePrescription:false,persisted:false,changeGrid:false};
 if(p.candidate==='rest')return {...base,status:'no-ride',scenarioMinutes:0,reason:'Aucune charge cycliste ajoutée.'};
 if(!Object.hasOwn(CAPS,p.candidate))return {...base,status:'blocked',reason:'Décision de prudence inchangée.'};
 if(environment==='unknown'||todaySessions>0)return {...base,status:'blocked',reason:'Environnement inconnu ou activité déjà enregistrée aujourd’hui.'};
 if(reference===null)return {...base,status:'insufficient',reason:'Aucune référence vérifiée.'};
 const r=validateReference(reference,now),recent=r.windows[0].byKind[environment],medium=r.windows[1].byKind[environment];
 if(medium.medianDeclaredMinutes===null)return {...base,status:'insufficient',reason:'Moins de trois dates distinctes dans les 28 derniers jours pour cet environnement.'};
 const windows=[28],refs=[medium.medianDeclaredMinutes];
 if(recent.medianDeclaredMinutes!==null){windows.unshift(7);refs.push(recent.medianDeclaredMinutes)}
 const n=5*Math.floor(Math.min(CAPS[p.candidate],...refs)/5),edge=p.candidate==='recovery'?5:10;
 if(n<2*edge+5)return {...base,status:'insufficient',referenceWindows:windows,reason:'Référence trop courte pour les trois phases expérimentales.'};
 return {...base,status:'scenario-only',scenarioMinutes:n,referenceWindows:windows,reason:'Arrondi inférieur et plafond expérimental ; ni dose validée ni preuve de tolérance.',phases:[{label:'Mise en route',minutes:edge,effort:'très facile'},{label:p.candidate==='cadence'?'Coordination souple':p.candidate==='endurance'?'Endurance facile':'Roulage souple',minutes:n-2*edge,effort:p.candidate==='recovery'?'très facile':'facile'},{label:'Retour au calme',minutes:edge,effort:'très facile'}]};
}
export function fromVerifiedState(s,input,now){
 ck(s?.report?.verified===true&&s.report.journalReadVerified===true&&s.report.historyReadOnly===true&&s.date===localDay(now),'Contexte à relire');
 const p=previewCoach(s.trend,s.journal,now,input),today=s.trend.rows[42].recordedSessions;
 let r=null;if(Object.hasOwn(CAPS,p.candidate)&&today===0&&input.environment!=='unknown')r=fromVerifiedGroup(s,now);
 return durationScenario(p,r,input.environment,today,now);
}
export function publicScenario(r){
 ck(r?.schema==='R11L-duration-scenario-v1'&&r.activePrescription===false,'Scénario non admissible');
 return {durationScenarioEvaluated:true,durationScenarioAvailable:r.status==='scenario-only',scenarioPhaseTotalsValid:r.phases.reduce((s,p)=>s+p.minutes,0)===(r.scenarioMinutes??0),individualDurationPrescribed:false,privateDurationValuesExported:false};
}
