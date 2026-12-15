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
import {runNewTests} from './tests.mjs';
async function runTests(){const checks=[...(await prior()).checks,...priorD().checks,...priorC().checks,...priorE().checks,...(await priorF()).checks,...priorG().checks,...priorH().checks,...priorI().checks,...priorJ().checks,...priorK().checks,...priorL().checks,...priorM().checks,...priorN().checks,...(await runNewTests()).checks];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
import {inspectConfirmations,review,saveConfirmation} from './bridge.mjs';
const $=id=>document.getElementById(id);let cache=null,simulation=null,report=null,running=false,invalid=false,refusal=null,state=null;
const ready=()=>cache?.ok&&cache.passed===171&&cache.total===171,safe=()=>ready()&&!navigator.onLine&&!document.hidden&&!invalid;
function buttons(){const ok=ready()&&!navigator.onLine&&!document.hidden;$('network').textContent=navigator.onLine?'Internet actif — couper avant essai':'Hors connexion';$('run').disabled=running||!ok;$('review').disabled=running||!ok||simulation?.passed!==653;$('cancel').disabled=!running;$('export').disabled=running||!ok||!simulation;$('reload').disabled=running;const edit=!!state&&ok&&!running&&!invalid;$('all').disabled=!edit;$('none').disabled=!edit;$('attest').disabled=!edit;$('save').disabled=!edit||!$('attest').checked;for(const e of $('days').querySelectorAll('input'))e.disabled=!edit;}
function invalidate(){if(running)invalid=true;report=null;state=null;$('confirm').hidden=true;buttons()}
async function task(f){running=true;invalid=false;refusal=null;report=null;buttons();try{await f()}catch(e){refusal=invalid?'interrupted':'refused';$('result').textContent='Lecture non confirmée : '+String(e.message).slice(0,160)}finally{running=false;buttons()}}
$('reload').onclick=()=>location.reload();$('cancel').onclick=()=>{invalid=true;report=null;buttons()};
$('run').onclick=()=>task(async()=>{simulation=null;const r=await runTests();if(!safe())throw Error('Conditions modifiées');simulation=r;$('status').textContent=r.passed+'/'+r.total+' contrôles réussis.'});
function render(){const r=review(state);report=r.report;$('result').textContent='Historique vérifié : '+report.activities+' activités. '+r.display;$('confirm').hidden=false;$('days').replaceChildren();for(const d of state.inv.rows.slice(0,42)){const label=document.createElement('label'),input=document.createElement('input');label.className='day';input.type='checkbox';input.value=d.date;input.checked=r.rec.valid.includes(d.date);label.append(input,document.createTextNode(' '+d.date+' — '+(d.overlaps?d.overlaps+' activité(s) connue(s)':'aucun vélo enregistré')+(r.rec.stale.includes(d.date)?' — à reconfirmer':'')));$('days').append(label);input.onchange=()=>{$('attest').checked=false;buttons()}}$('attest').checked=false;buttons()}
$('all').onclick=()=>{for(const e of $('days').querySelectorAll('input'))e.checked=true;$('attest').checked=false;buttons()};
$('none').onclick=()=>{for(const e of $('days').querySelectorAll('input'))e.checked=false;$('attest').checked=false;buttons()};
$('attest').onchange=buttons;
$('review').onclick=()=>task(async()=>{state=null;$('confirm').hidden=true;$('result').textContent='Vérification des archives…';const s=await inspectConfirmations(Date.now(),{active:safe,progress:(i,n)=>{$('result').textContent='FIT vérifiés : '+i+'/'+n}});if(!safe())throw Error('Interruption');state=s;render()});
$('save').onclick=()=>{if(!state||!$('attest').checked||!safe())return;const dates=[...$('days').querySelectorAll('input:checked')].map(e=>e.value),old=state;task(async()=>{state=null;$('confirm').hidden=true;const s=await saveConfirmation(old,dates,{active:safe});if(!safe())throw Error('Écriture éventuellement terminée : relire le calendrier');state=s;render()})};
$('export').onclick=()=>{const data={version:'R10O-local-confirmations-v1',cache,simulation,report,refusal,networkAtEnd:navigator.onLine,interrupted:invalid};const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-R10O-local-confirmations.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)};
window.addEventListener('online',invalidate);window.addEventListener('offline',buttons);document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)invalidate();else buttons()});
async function setup(){try{await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});const c=navigator.serviceWorker.controller;if(!c||c.scriptURL!==new URL('./sw.js',location.href).href)throw Error('Recharger en ligne pour activer le cache');cache=await new Promise((ok,no)=>{const ch=new MessageChannel(),t=setTimeout(()=>{ch.port1.close();no(Error('Audit sans réponse'))},15614);ch.port1.onmessage=e=>{clearTimeout(t);ch.port1.close();ok(e.data)};c.postMessage('audit-r10o',[ch.port2])});$('cache').textContent=cache.passed+'/171 ressources vérifiées. '+(ready()?'Banc prêt.':'Cache incomplet.')}catch(e){$('cache').textContent=e.message}buttons()}
navigator.serviceWorker?.addEventListener('controllerchange',()=>{cache=null;invalidate();$('cache').textContent='Recharger en ligne.'});buttons();setup();
