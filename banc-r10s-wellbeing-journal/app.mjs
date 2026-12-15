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
import {runNewTests} from './tests.mjs';
async function runTests(){const checks=[...(await prior()).checks,...priorD().checks,...priorC().checks,...priorE().checks,...(await priorF()).checks,...priorG().checks,...priorH().checks,...priorI().checks,...priorJ().checks,...priorK().checks,...priorL().checks,...priorM().checks,...priorN().checks,...(await priorO()).checks,...(await priorP()).checks,...(await priorQ()).checks,...priorR().checks,...(await runNewTests()).checks];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
import {inspectJournal,displayJournal,saveToday} from './bridge.mjs';
const $=id=>document.getElementById(id);let cache=null,simulation=null,report=null,running=false,invalid=false,refusal=null,state=null;
const ready=()=>cache?.ok&&cache.passed===191&&cache.total===191,safe=()=>ready()&&!navigator.onLine&&!document.hidden&&!invalid;
function buttons(){const ok=ready()&&!navigator.onLine&&!document.hidden;$('network').textContent=navigator.onLine?'Internet actif — couper avant essai':'Hors connexion';$('run').disabled=running||!ok;$('review').disabled=running||!ok||simulation?.passed!==723;$('cancel').disabled=!running;$('export').disabled=running||!ok||!simulation;$('reload').disabled=running;const edit=!!state&&ok&&!running&&!invalid;for(const k of ['fatigue','legs','sleep','stress','health','feel','save','remove','loadToday'])$(k).disabled=!edit;if(edit){const has=state.journal.records.some(r=>r.date===state.date);$('remove').disabled=!has;$('loadToday').disabled=!has;}}
function invalidate(){if(running)invalid=true;report=null;state=null;resetFeel();buttons()}
async function task(f){running=true;invalid=false;refusal=null;report=null;buttons();try{await f()}catch(e){refusal=invalid?'interrupted':'refused';$('result').textContent='Lecture non confirmée : '+String(e.message).slice(0,160)}finally{running=false;buttons()}}
$('reload').onclick=()=>location.reload();$('cancel').onclick=()=>{invalid=true;report=null;buttons()};
$('run').onclick=()=>task(async()=>{simulation=null;state=null;resetFeel();const r=await runTests();if(!safe())throw Error('Conditions modifiées');simulation=r;$('status').textContent=r.passed+'/'+r.total+' contrôles réussis.'});
const keys=['fatigue','legs','sleep','stress','health'];
function resetFeel(){for(const k of keys)$(k).value='unknown'}
const values=()=>Object.fromEntries(keys.map(k=>[k,$(k).value]));
function render(s){state=s;report=s.report;$('result').textContent='Historique vérifié : '+report.activities+' activités.\n'+displayJournal(s,values());buttons()}
$('review').onclick=()=>task(async()=>{state=null;resetFeel();$('journalStatus').textContent='';$('result').textContent='Vérification des archives…';const s=await inspectJournal(Date.now(),{active:safe,progress:(i,n)=>{$('result').textContent='FIT vérifiés : '+i+'/'+n}});if(!safe())throw Error('Interruption');render(s)});
$('feel').onclick=()=>{if(!state||!safe())return;try{$('result').textContent=displayJournal(state,values())}catch(e){$('result').textContent='Relire le contexte et le journal.'}};
$('loadToday').onclick=()=>{if(!state||!safe())return;const r=state.journal.records.find(r=>r.date===state.date);if(r){for(const k of keys)$(k).value=r.feel[k];$('journalStatus').textContent='Observation précédente relue ; vérifier si elle est toujours actuelle.'}};
function edit(action){if(!state||!safe())return;const old=state,f=values();if(!window.confirm(action==='remove'?'Supprimer uniquement l’observation du jour ?':'Enregistrer ces réponses privées sur cet appareil ?'))return;task(async()=>{state=null;const s=await saveToday(old,f,action,{active:safe,explicit:true});if(!safe())throw Error('Interruption : relire le journal');if(action==='remove')resetFeel();render(s);$('journalStatus').textContent=action==='remove'?'Observation du jour supprimée.':'Observation du jour enregistrée et relue.'})}
$('save').onclick=()=>edit('save');$('remove').onclick=()=>edit('remove');
$('export').onclick=()=>{const data={version:'R10S-wellbeing-journal-v1',cache,simulation,report,refusal,networkAtEnd:navigator.onLine,interrupted:invalid};const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-R10S-wellbeing-journal.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)};
window.addEventListener('online',invalidate);window.addEventListener('offline',buttons);document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)invalidate();else buttons()});
async function setup(){try{await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});const c=navigator.serviceWorker.controller;if(!c||c.scriptURL!==new URL('./sw.js',location.href).href)throw Error('Recharger en ligne pour activer le cache');cache=await new Promise((ok,no)=>{const ch=new MessageChannel(),t=setTimeout(()=>{ch.port1.close();no(Error('Audit sans réponse'))},15614);ch.port1.onmessage=e=>{clearTimeout(t);ch.port1.close();ok(e.data)};c.postMessage('audit-r10s',[ch.port2])});$('cache').textContent=cache.passed+'/191 ressources vérifiées. '+(ready()?'Banc prêt.':'Cache incomplet.')}catch(e){$('cache').textContent=e.message}buttons()}
navigator.serviceWorker?.addEventListener('controllerchange',()=>{cache=null;invalidate();$('cache').textContent='Recharger en ligne.'});buttons();setup();
