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
import {runNewTests} from './tests.mjs';
async function runTests(){const checks=[...(await prior()).checks,...priorD().checks,...priorC().checks,...priorE().checks,...(await priorF()).checks,...priorG().checks,...priorH().checks,...priorI().checks,...priorJ().checks,...priorK().checks,...priorL().checks,...priorM().checks,...priorN().checks,...(await priorO()).checks,...(await priorP()).checks,...(await runNewTests()).checks];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
import {previewRecovery,checkFile,restoreFile} from './bridge.mjs';
const $=id=>document.getElementById(id);let cache=null,simulation=null,report=null,running=false,invalid=false,refusal=null,state=null,preview=null;
const ready=()=>cache?.ok&&cache.passed===181&&cache.total===181,safe=()=>ready()&&!navigator.onLine&&!document.hidden&&!invalid;
function buttons(){const ok=ready()&&!navigator.onLine&&!document.hidden;$('network').textContent=navigator.onLine?'Internet actif — couper avant essai':'Hors connexion';$('run').disabled=running||!ok;$('review').disabled=running||!ok||simulation?.passed!==687;$('cancel').disabled=!running;$('export').disabled=running||!ok||!simulation;$('reload').disabled=running;const edit=!!state&&ok&&!running&&!invalid;$('file').disabled=!edit;$('attest').disabled=!edit||!preview?.plan?.eligible;$('restore').disabled=!edit||!preview?.plan?.eligible||!$('attest').checked;}
function invalidate(){if(running)invalid=true;report=null;state=null;preview=null;$('attest').checked=false;$('fileStatus').textContent='';buttons()}
async function task(f){running=true;invalid=false;refusal=null;report=null;buttons();try{await f()}catch(e){refusal=invalid?'interrupted':'refused';$('result').textContent='Lecture non confirmée : '+String(e.message).slice(0,160)}finally{running=false;buttons()}}
$('reload').onclick=()=>location.reload();$('cancel').onclick=()=>{invalid=true;report=null;buttons()};
$('run').onclick=()=>task(async()=>{simulation=null;state=null;preview=null;$('attest').checked=false;const r=await runTests();if(!safe())throw Error('Conditions modifiées');simulation=r;$('status').textContent=r.passed+'/'+r.total+' contrôles réussis.'});
const opts=()=>({active:safe,progress:(i,n)=>{$('result').textContent='FIT vérifiés : '+i+'/'+n}});
$('attest').onchange=buttons;
$('review').onclick=()=>task(async()=>{state=null;preview=null;$('attest').checked=false;$('fileStatus').textContent='';$('result').textContent='Vérification des archives…';const s=await previewRecovery(Date.now(),opts());if(!safe())throw Error('Interruption');state=s;report=s.report;$('result').textContent=s.display});
$('file').onchange=()=>{const f=$('file').files[0];$('file').value='';if(!state||!f||!safe())return;preview=null;$('attest').checked=false;task(async()=>{if(f.size>32000000)throw Error('Fichier trop volumineux');const s=await checkFile(await f.text(),opts());if(!safe())throw Error('Interruption');state=s;preview=s;report=s.report;$('fileStatus').textContent=({identical:'Sauvegarde identique : restauration inutile, aucune écriture.', 'existing-journal':'Journal existant différent : restauration refusée.', 'empty-backup':'Sauvegarde vide : restauration refusée.', 'source-unverified':'Preuves non vérifiables : restauration refusée.', eligible:'Journal vierge et preuves concordantes : restauration possible après confirmation explicite.'})[s.plan.status];$('result').textContent=s.display})};
$('restore').onclick=()=>{if(!preview?.plan?.eligible||!$('attest').checked||!safe())return;const p=preview;preview=null;$('attest').checked=false;task(async()=>{state=null;const r=await restoreFile(p,{...opts(),explicit:true});if(!safe())throw Error('Interruption : relire le journal');state=r;report=r.report;$('result').textContent=r.display;$('fileStatus').textContent='Restauration vérifiée.'})};
$('export').onclick=()=>{const data={version:'R10Q-calendar-recovery-v1',cache,simulation,report,refusal,networkAtEnd:navigator.onLine,interrupted:invalid};const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-R10Q-calendar-recovery.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)};
window.addEventListener('online',invalidate);window.addEventListener('offline',buttons);document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)invalidate();else buttons()});
async function setup(){try{await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});const c=navigator.serviceWorker.controller;if(!c||c.scriptURL!==new URL('./sw.js',location.href).href)throw Error('Recharger en ligne pour activer le cache');cache=await new Promise((ok,no)=>{const ch=new MessageChannel(),t=setTimeout(()=>{ch.port1.close();no(Error('Audit sans réponse'))},15614);ch.port1.onmessage=e=>{clearTimeout(t);ch.port1.close();ok(e.data)};c.postMessage('audit-r10q',[ch.port2])});$('cache').textContent=cache.passed+'/181 ressources vérifiées. '+(ready()?'Banc prêt.':'Cache incomplet.')}catch(e){$('cache').textContent=e.message}buttons()}
navigator.serviceWorker?.addEventListener('controllerchange',()=>{cache=null;invalidate();$('cache').textContent='Recharger en ligne.'});buttons();setup();
