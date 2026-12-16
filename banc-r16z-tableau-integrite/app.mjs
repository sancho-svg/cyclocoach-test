import {diagnostic} from '../banc-r16r-tableau-coach/model.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const $=id=>document.getElementById(id);
import {createSession,diagnostic as sessionDiagnostic} from '../banc-r16y-integrite-reutilisation/session.mjs';
const session=createSession();
let ready=false,busy=false,epoch=0,report=null,pairData=null,pairReport=null,displayDay=localDay(Date.now());
const offline=()=>!navigator.onLine&&!document.hidden;
const fmt=v=>v===null?'repère insuffisant':Math.round(v)+' min (médiane)';
function refresh(){$('network').textContent=navigator.onLine?'Internet actif — couper avant lecture':'Hors connexion';$('read').disabled=!ready||busy||!offline();$('fresh').disabled=$('read').disabled;$('cancel').disabled=!busy;$('export').disabled=busy||!report||!offline();$('compare').disabled=!ready||busy||!offline();$('pairExport').disabled=busy||!pairReport||!offline();for(const id of ['slope','clock','resolution'])$(id).disabled=busy||!offline()||!pairData}
function stop(){const wasBusy=busy;epoch++;busy=false;session.clear();clearPairs();$('dashboard').hidden=true;report=null;$('phase').textContent=wasBusy?'Lecture interrompue.':'Contexte à relire.';$('analysisCount').textContent='Résultats précédents invalidés.';refresh()}
function render(m){
 $('coverage').textContent=m.coverage.confirmed+' / 42 journées confirmées ; '+m.coverage.unknown+' non confirmées. '+m.coverage.recent3Missing+' journée(s) à vérifier parmi les trois dernières.';
 $('caution').textContent=m.caution;
 $('durations').textContent=m.duration.map(w=>w.days+' jours : route '+w.road.sessions+' séance(s), '+fmt(w.road.median)+' ; home-trainer '+w.indoor.sessions+' séance(s), '+fmt(w.indoor.median)).join('\n');
 $('calendar').textContent=m.rows.map(r=>new Date(r.date+'T12:00:00Z').toLocaleDateString('fr-FR',{weekday:'short',day:'numeric',month:'short',timeZone:'Europe/Paris'})+' — '+r.label).join('\n')||'Aucun créneau disponible dans cet aperçu.';
 const a=m.appointment;$('appointment').textContent=a.declaredReference?'Repère déclaré : '+a.declaredReference.date+'. Réévaluation indicative : '+a.indicativeReviewDate+'.':a.historyStatus==='no-known-assessment'?'Aucune évaluation connue déclarée.':'Historique des évaluations inconnu. Aucune échéance inventée.';
 $('missing').textContent=m.missing.map(s=>'• '+s).join('\n');$('dashboard').hidden=false;
}
async function readContext(force=false){if(busy||!offline())return;const token=++epoch,day=localDay(Date.now());busy=true;report=null;clearPairs();$('dashboard').hidden=true;$('phase').textContent='Lecture des données locales…';refresh();
 const active=()=>busy&&token===epoch&&offline()&&localDay(Date.now())===day;
 try{const r=await session.run({explicit:true,refresh:force,active,progress:(i,n)=>{if(active())$('phase').textContent='FIT vérifiés : '+i+' / '+n}});if(!active())return;render(r.model);showCount(r);report={...diagnostic(r.model),...sessionDiagnostic(r),schema:'R16Z-P1-diagnostic-v1'};$('phase').textContent='Contexte local lu. Aucun enregistrement modifié.'}
 catch(e){if(token!==epoch)return;report={schema:'R16Z-P1-diagnostic-v1',status:'read-refused',localHistoryRead:false,activePrescription:false,privateValuesExported:false};$('phase').textContent='Lecture non aboutie : '+String(e.message).slice(0,160)}
 finally{if(token===epoch){busy=false;refresh()}}
}
$('read').onclick=()=>readContext(false);$('fresh').onclick=()=>readContext(true);
function showCount(r){$('analysisCount').textContent='Analyses complètes depuis l’ouverture : '+r.fullAnalyses+(r.reused?' — résultats réutilisés.':' — historique vérifié.');}
$('cancel').onclick=stop;$('export').onclick=()=>{if(!report||busy||!offline())return;const u=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-R16Z-tableau-de-bord.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
function checkDay(){const day=localDay(Date.now());if(day!==displayDay){displayDay=day;stop()}}
window.addEventListener('online',stop);window.addEventListener('offline',()=>{checkDay();refresh()});document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else{checkDay();refresh()}});window.addEventListener('focus',checkDay);setInterval(checkDay,1000);
import {slopes,modes,comparisonView,inspectComparisons,diagnostic as pairDiagnostic} from '../banc-r16t-coach-comparaisons/comparisons-view.mjs';
function clearPairs(){pairData=null;pairReport=null;$('comparisons').hidden=true;$('pairRows').replaceChildren()}
for(const s of slopes)$('slope').append(new Option(s,s));$('slope').value='5–6 %';
for(const [k,v] of Object.entries(modes))$('clock').append(new Option(v,k));
function renderPairs(){
 if(!pairData)return;
 const m=comparisonView(pairData,{mode:$('clock').value,slope:$('slope').value,resolution:$('resolution').value});
 $('pairInfo').textContent=m.activities+' activités dans l’inventaire. '+m.modeLabel+' ; '+m.entries.length+' comparaison(s) pour cette pente.';
 $('pairRows').replaceChildren();
 if(m.empty){$('pairRows').textContent='Données insuffisantes pour une comparaison répétée dans cette catégorie.';return}
 for(const e of m.entries){
 const box=document.createElement('div');box.className='pair';
 const h=document.createElement('h3');h.textContent=e.cadence;box.append(h);
 for(const line of [e.days+' dates UTC'+(e.cell?' · '+e.cell:''),'Écart vitesse : '+e.speed+' km/h','Écart VAM : '+(e.vam==='—'?'—':e.vam+' m/h'),'Écart FC : '+e.heart+' bpm','Écart VAM/FC : '+e.ratio,'Vitesse : '+e.speedSensitivity,'VAM : '+e.vamSensitivity]){const p=document.createElement('p');p.textContent=line;box.append(p)}
 $('pairRows').append(box);
 }
}
for(const id of ['slope','clock','resolution'])$(id).onchange=renderPairs;
$('compare').onclick=async()=>{
 if(busy||!offline())return;
 const token=++epoch,day=localDay(Date.now());busy=true;clearPairs();$('dashboard').hidden=true;report=null;$('phase').textContent='Vérification de la collection…';refresh();
 const active=()=>busy&&token===epoch&&offline()&&localDay(Date.now())===day;
 try{const r=await session.run({explicit:true,active,progress:(i,n)=>{if(active()&&Number.isFinite(i)&&Number.isFinite(n))$('phase').textContent='FIT vérifiés : '+i+' / '+n}});
 if(!active())return;showCount(r);render(r.model);report={...diagnostic(r.model),...sessionDiagnostic(r),schema:'R16Z-P1-diagnostic-v1'};pairData=r.comparisons;renderPairs();$('comparisons').hidden=false;pairReport={...pairDiagnostic(r.comparisons),...sessionDiagnostic(r),schema:'R16Z-comparaisons-diagnostic-v1'};$('phase').textContent='Comparaisons locales terminées. Grille inchangée.'}
 catch(e){if(token!==epoch)return;clearPairs();pairReport={schema:'R16Z-comparaisons-diagnostic-v1',status:'read-refused',localHistoryRead:false,gridChangeAuthorized:false,activePrescription:false,privateValuesExported:false};$('phase').textContent='Comparaison non aboutie : '+String(e.message).slice(0,160)}
 finally{if(token===epoch){busy=false;refresh()}}
};
$('pairExport').onclick=()=>{if(!pairReport||busy||!offline())return;const u=URL.createObjectURL(new Blob([JSON.stringify(pairReport,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-R16Z-comparaisons.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
ready=true;$('module').textContent='R16Z-P1 prêt.';refresh();
