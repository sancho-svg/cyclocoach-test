import {runTests as prior} from '../banc-r10b-library/tests.mjs';
import {runNewTests as priorD} from '../banc-r10d-daily-history/tests.mjs';
import {runTests as priorC} from '../banc-r10e-calendar/r10c.mjs';
import {runNewTests as priorE} from '../banc-r10e-calendar/tests.mjs';
import {runNewTests as priorF} from '../banc-r10f-calendar-storage/tests.mjs';
import {runNewTests as priorG} from '../banc-r10g-calendar-delta/tests.mjs';
import {runNewTests as priorH} from '../banc-r10h-local-calendar/tests.mjs';
import {runNewTests as priorI} from '../banc-r10i-local-load/tests.mjs';
import {runNewTests as priorJ} from '../banc-r10j-local-coverage/tests.mjs';
import {runNewTests as priorK} from '../banc-r10k-load-bounds/tests.mjs';
import {runNewTests as priorL} from '../banc-r10l-timer-audit/tests.mjs';
import {runNewTests as priorM} from '../banc-r10m-conditional-load/tests.mjs';
import {runNewTests as priorN} from '../banc-r10n-local-trends/tests.mjs';
import {runNewTests as priorO} from '../banc-r10o-local-confirmations/tests.mjs';
import {runNewTests as priorP} from '../banc-r10p-calendar-backup/tests.mjs';
import {runNewTests as priorQ} from '../banc-r10q-calendar-recovery/tests.mjs';
import {runNewTests as priorR} from '../banc-r10r-training-context/tests.mjs';
import {runNewTests as priorS} from '../banc-r10s-wellbeing-journal/tests.mjs';
import {validateBatch,mayStart,existingObservation,runCentralTests} from './central.mjs';
import {previewCoach,runGroupTests} from './sport.mjs';
import {runScienceTests,inspectScience,explainPreview,referencesText} from './science-r10v.mjs';
import {inspectGroup,confirmGroup} from './group.mjs';
async function runTests(){const checks=[...(await prior()).checks,...priorD().checks,...priorC().checks,...priorE().checks,...(await priorF()).checks,...priorG().checks,...priorH().checks,...priorI().checks,...priorJ().checks,...priorK().checks,...priorL().checks,...priorM().checks,...priorN().checks,...(await priorO()).checks,...(await priorP()).checks,...(await priorQ()).checks,...priorR().checks,...(await priorS()).checks,...(await runCentralTests()).checks,...runGroupTests().checks,...runScienceTests().checks];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
import {displayJournal,saveToday} from '../banc-r10s-wellbeing-journal/bridge.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const $=id=>document.getElementById(id),keys=['fatigue','legs','sleep','stress','health'];
let cache=null,simulation=null,report=null,state=null,running=false,invalid=false,attempted=false,refusal=null;
const ready=()=>cache?.ok===true&&cache.passed===198&&cache.total===198&&cache.version==='central-r10uv-v2',safe=()=>ready()&&!navigator.onLine&&!document.hidden&&!invalid;
const values=()=>Object.fromEntries(keys.map(k=>[k,$(k).value]));
function resetFeel(){for(const k of keys)$(k).value='unknown'}
function buttons(){
 const ok=ready()&&!navigator.onLine&&!document.hidden;
 $('network').textContent=navigator.onLine?'Internet actif — couper pour lancer la validation':'Hors connexion';
 $('run').disabled=running||!ok;$('cancel').disabled=!running;$('export').disabled=running||!ok||!simulation;$('reload').disabled=running;
 const edit=!!state&&ok&&!running&&!invalid&&state.date===localDay(Date.now());
 for(const k of [...keys,'feel','save','remove','loadToday'])$(k).disabled=!edit;
 for(const k of ['allDays','confirmDays','goal','environment','weather','currentFeel','coachPreview'])$(k).disabled=!edit;
 for(const e of $('calendarDays').querySelectorAll('input'))e.disabled=!edit;
 if(edit){const has=!!existingObservation(state);$('remove').disabled=!has;$('loadToday').disabled=!has}
}
function invalidate(){$('calendarDays').replaceChildren();$('coachResult').textContent='';$('currentFeel').checked=false;if(running)invalid=true;report=null;state=null;resetFeel();$('journalStatus').textContent='';$('result').textContent='';$('phase').textContent='Conditions modifiées. Relancer hors connexion si nécessaire.';buttons()}
async function task(f){running=true;invalid=false;refusal=null;buttons();try{await f()}catch(e){report=null;refusal=invalid?'interrupted':'refused';$('phase').textContent='Validation non terminée : '+String(e.message).slice(0,160)}finally{running=false;buttons()}}
function render(s,prefill=false){
 $('currentFeel').checked=false;$('coachResult').textContent='';renderCalendar(s);
 const science=inspectScience(s,Date.now()),display=displayJournal(s)+'\n\n'+science.display;state=s;report={...s.report,...science.report,schema:'R10UV-central-review-v2',batchVerified:true,storedDataRead:true,privateValuesExported:false};
 if(prefill){resetFeel();const p=existingObservation(s);if(p){for(const k of keys)$(k).value=p.feel[k];$('journalStatus').textContent='Observation du jour retrouvée à '+new Date(p.observedAt).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Paris'})+'. À vérifier avant de l’utiliser comme ressenti actuel. Aucune écriture.'}else $('journalStatus').textContent='Aucune observation du jour à récupérer. Saisie facultative.'}
 $('result').textContent='Historique vérifié : '+report.activities+' activités. '+report.confirmedDays+' journées confirmées.\n'+display;
 buttons();
}
function renderCalendar(s){
 $('calendarDays').replaceChildren();
 for(const d of s.calendar.inv.rows.slice(0,42)){const l=document.createElement('label'),i=document.createElement('input');l.className='day';i.type='checkbox';i.value=d.date;i.checked=s.valid.includes(d.date);l.append(i,document.createTextNode(' '+d.date+' — '+(d.overlaps?d.overlaps+' activité(s) connue(s)':'aucun vélo enregistré')+(s.stale.includes(d.date)?' — à reconfirmer':'')));$('calendarDays').append(l)}
}
$('allDays').onclick=()=>{if(!state||!safe()||running)return;for(const i of $('calendarDays').querySelectorAll('input'))i.checked=true};
$('confirmDays').onclick=()=>{if(!state||!safe()||running)return;const old=state,dates=[...$('calendarDays').querySelectorAll('input:checked')].map(e=>e.value);if(!window.confirm('Confirmer que toutes les séances cyclistes des journées cochées figurent dans l’historique ? Les autres journées restent non confirmées.'))return;task(async()=>{state=null;report=null;const s=await confirmGroup(old,dates,{active:safe,explicit:true,progress:(i,n)=>{$('phase').textContent='FIT vérifiés : '+i+'/'+n}});if(!safe())throw Error('Relire le calendrier');render(s,true);$('phase').textContent='Calendrier enregistré et relu.'})};
for(const k of keys)$(k).onchange=()=>{$('currentFeel').checked=false;$('coachResult').textContent=''};
for(const k of ['goal','environment','weather','currentFeel'])$(k).onchange=()=>{$('coachResult').textContent=''};
$('coachPreview').onclick=()=>{if(!state||!safe()||running)return;try{const p=previewCoach(state.trend,state.journal,Date.now(),{goal:$('goal').value,environment:$('environment').value,weather:$('weather').value,confirmedNow:$('currentFeel').checked,feel:values()});const evidence=explainPreview(p);const labels={stop:'Ne pas s’entraîner',rest:'Repos à examiner',unavailable:'Conditions non vérifiées',review:'Réévaluation nécessaire',recovery:'Roulage très facile à examiner',cadence:'Cadence facile à examiner',endurance:'Endurance facile à examiner'};$('coachResult').textContent=labels[p.candidate]+'\n'+p.reason+'\n'+evidence.objective+'\n'+evidence.limit+'\n'+evidence.measure+'\nAucune prescription, durée ou score physiologique.\nRéférences : '+evidence.references.map(r=>r.title+' ('+r.year+') — '+r.url).join('\n')+'\nRègles expérimentales.'}catch(e){$('coachResult').textContent='Contexte à relire.'}};
function launch(){
 if(running||!ready()||navigator.onLine||document.hidden)return;
 attempted=true;simulation=null;state=null;report=null;resetFeel();$('result').textContent='';$('journalStatus').textContent='';
 task(async()=>{const r=await validateBatch({run:async()=>{const x=await runTests();simulation=x;$('status').textContent=x.passed+'/'+x.total+' contrôles réussis.';return x},read:()=>inspectGroup(Date.now(),{active:safe,progress:(i,n)=>{$('phase').textContent='FIT vérifiés : '+i+'/'+n}}),active:safe,expected:763,onStage:s=>{$('phase').textContent=s==='tests'?'Contrôles automatiques en cours…':'Lecture des données locales…'}});
 if(r.state){render(r.state,true);$('phase').textContent='Validation groupée terminée. Exporter le diagnostic global.'}else{$('phase').textContent='Échec de contrôle : lecture bloquée. Exporter le diagnostic.';refusal='tests-failed'}});
}
function auto(){buttons();if(mayStart({ready:ready(),online:navigator.onLine,hidden:document.hidden,running,attempted}))launch()}
$('run').onclick=launch;$('cancel').onclick=()=>{invalid=true;state=null;report=null;buttons()};$('reload').onclick=()=>location.reload();
$('feel').onclick=()=>{if(state&&safe())try{$('result').textContent=displayJournal(state,values())}catch{$('phase').textContent='Relire le contexte.'}};
$('loadToday').onclick=()=>{$('currentFeel').checked=false;$('coachResult').textContent='';if(state&&safe()){const p=existingObservation(state);if(p){for(const k of keys)$(k).value=p.feel[k];$('journalStatus').textContent='Observation relue, à vérifier.'}}};
function edit(action){if(!state||!safe()||running)return;const old=state,f=values();if(!window.confirm(action==='remove'?'Supprimer uniquement l’observation du jour ?':'Enregistrer ces réponses privées sur cet appareil ?'))return;task(async()=>{state=null;report=null;const s=await saveToday(old,f,action,{active:safe,explicit:true});if(!safe())throw Error('Relire le journal');if(action==='remove')resetFeel();render(s);$('journalStatus').textContent=action==='remove'?'Observation supprimée.':'Observation enregistrée et relue.'})}
$('save').onclick=()=>edit('save');$('remove').onclick=()=>edit('remove');
$('export').onclick=()=>{if(running||!simulation||!ready()||navigator.onLine)return;const data={version:'central-r10uv-v2',cache,simulation,report,refusal,networkAtEnd:navigator.onLine,interrupted:invalid};const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-central-R10UV.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)};
window.addEventListener('online',invalidate);window.addEventListener('offline',auto);document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)invalidate();else auto()});
async function setup(){try{const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});const c=navigator.serviceWorker.controller;if(!c||c.scriptURL!==new URL('./sw.js',location.href).href)throw Error('Recharger en ligne pour activer le cache');cache=await new Promise((ok,no)=>{const ch=new MessageChannel(),t=setTimeout(()=>{ch.port1.close();no(Error('Audit sans réponse'))},30000);ch.port1.onmessage=e=>{clearTimeout(t);ch.port1.close();ok(e.data)};c.postMessage('audit-central',[ch.port2])});$('cache').textContent=cache.passed+'/198 ressources vérifiées. '+(ready()?'Banc prêt.':'Version ou cache incomplet.');$('phase').textContent=ready()?'Couper Internet pour démarrer automatiquement.':'Recharger en ligne.';if(reg.waiting)$('phase').textContent='Mise à jour disponible : fermer les onglets du banc puis rouvrir en ligne.'}catch(e){$('cache').textContent=e.message}auto()}
navigator.serviceWorker?.addEventListener('controllerchange',()=>{cache=null;invalidate();$('cache').textContent='Recharger en ligne.'});$('references').textContent=referencesText();buttons();setup();
