import {inspectDashboard,diagnostic} from './model.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const $=id=>document.getElementById(id);
let ready=false,busy=false,epoch=0,report=null;
const offline=()=>!navigator.onLine&&!document.hidden;
const fmt=v=>v===null?'repère insuffisant':Math.round(v)+' min (médiane)';
function refresh(){$('network').textContent=navigator.onLine?'Internet actif — couper avant lecture':'Hors connexion';$('read').disabled=!ready||busy||!offline();$('cancel').disabled=!busy;$('export').disabled=busy||!report}
function stop(){if(!busy)return;epoch++;busy=false;$('dashboard').hidden=true;$('phase').textContent='Lecture interrompue.';report={schema:'R16R-P1-diagnostic-v1',status:'interrupted',localHistoryRead:false,activePrescription:false,privateValuesExported:false};refresh()}
function render(m){
 $('coverage').textContent=m.coverage.confirmed+' / 42 journées confirmées ; '+m.coverage.unknown+' non confirmées. '+m.coverage.recent3Missing+' journée(s) à vérifier parmi les trois dernières.';
 $('caution').textContent=m.caution;
 $('durations').textContent=m.duration.map(w=>w.days+' jours : route '+w.road.sessions+' séance(s), '+fmt(w.road.median)+' ; home-trainer '+w.indoor.sessions+' séance(s), '+fmt(w.indoor.median)).join('\n');
 $('calendar').textContent=m.rows.map(r=>new Date(r.date+'T12:00:00Z').toLocaleDateString('fr-FR',{weekday:'short',day:'numeric',month:'short',timeZone:'Europe/Paris'})+' — '+r.label).join('\n')||'Aucun créneau disponible dans cet aperçu.';
 const a=m.appointment;$('appointment').textContent=a.declaredReference?'Repère déclaré : '+a.declaredReference.date+'. Réévaluation indicative : '+a.indicativeReviewDate+'.':a.historyStatus==='no-known-assessment'?'Aucune évaluation connue déclarée.':'Historique des évaluations inconnu. Aucune échéance inventée.';
 $('missing').textContent=m.missing.map(s=>'• '+s).join('\n');$('dashboard').hidden=false;
}
$('read').onclick=async()=>{if(busy||!offline())return;const token=++epoch,day=localDay(Date.now());busy=true;report=null;$('dashboard').hidden=true;$('phase').textContent='Lecture des données locales…';refresh();
 const active=()=>busy&&token===epoch&&offline()&&localDay(Date.now())===day;
 try{const m=await inspectDashboard({explicit:true,active,progress:(i,n)=>{if(active())$('phase').textContent='FIT vérifiés : '+i+' / '+n}});if(!active())return;render(m);report={...diagnostic(m),networkAtEnd:false};$('phase').textContent='Contexte local lu. Aucun enregistrement modifié.'}
 catch(e){if(token!==epoch)return;report={schema:'R16R-P1-diagnostic-v1',status:'read-refused',localHistoryRead:false,activePrescription:false,privateValuesExported:false};$('phase').textContent='Lecture non aboutie : '+String(e.message).slice(0,160)}
 finally{if(token===epoch){busy=false;refresh()}}
};
$('cancel').onclick=stop;$('export').onclick=()=>{if(!report||busy)return;const u=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-R16R-tableau-de-bord.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
window.addEventListener('online',()=>{stop();$('dashboard').hidden=true;refresh()});window.addEventListener('offline',refresh);document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();$('dashboard').hidden=true}refresh()});
ready=true;$('module').textContent='R16R-P1 prêt.';refresh();
