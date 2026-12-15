import {discoverDetailed,failureInfo} from './transport.mjs';
import {runTransportTests} from './transport-tests.mjs';
import {openLibrary,readLibrary,storePage,readTopic} from '../banc-r11a-recherche/library.mjs';
import {runResearchTests} from '../banc-r11a-recherche/tests.mjs';
import {runLibraryTests,runLibraryStorageTests} from '../banc-r11a-recherche/library-tests.mjs';
const $=id=>document.getElementById(id),VERSION='R11D-v1',EXPECTED=56,RESOURCES=8;
let cache=null,tests=null,busy=false,attempted=false,invalid=false,pending=null,controller=null,ledger=null,live=null,offlineRead=null,saveProof=null;
const ready=()=>cache?.version===VERSION&&cache.ok&&cache.total===RESOURCES&&cache.passed===RESOURCES;
const passed=()=>tests?.passed===EXPECTED&&tests.total===EXPECTED;
const safe=()=>!document.hidden&&!invalid&&ready();
function buttons(){
 const ok=safe()&&!busy&&passed();
 $('run').disabled=!safe()||busy||navigator.onLine||attempted;
 $('topic').disabled=!ok;$('consent').disabled=!ok||!navigator.onLine;
 $('search').disabled=!ok||!navigator.onLine||!$('consent').checked;
 $('cancel').disabled=!controller;
 $('save').disabled=!ok||!pending||!ledger||pending.page.topic!==$('topic').value;
 $('read').disabled=!ok||navigator.onLine;
 $('export').disabled=!ok||navigator.onLine;
}
function list(id,rows){const el=$(id);el.replaceChildren();for(const r of rows){const li=document.createElement('li'),a=document.createElement('a');a.textContent=r.title+' ('+r.year+')';a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';li.append(a);el.append(li)}}
async function load(){const db=await openLibrary();try{return await readLibrary(db)}finally{db.close()}}
function showSaved(){const t=readTopic(ledger,$('topic').value,Date.now());list('saved',t.records);$('localStatus').textContent=t.status==='not-saved'?'Aucune recherche conservée pour ce thème.':t.records.length+' référence(s) non évaluée(s) — '+new Date(t.fetchedAt).toLocaleDateString('fr-FR')+(t.status==='refresh-suggested'?' — actualisation suggérée.':'.');return t}
function clearPending(){pending=null;$('consent').checked=false;list('results',[])}
function guide(){if(!ready()||busy)return;if(!passed())$('phase').textContent='Coupe Internet : les contrôles se lancent automatiquement.';else if(!saveProof)$('phase').textContent=navigator.onLine?'Choisis un domaine, autorise la recherche et conserve les résultats.':'Réactive Internet sans fermer la page pour effectuer la recherche.';else $('phase').textContent=navigator.onLine?'Références conservées. Coupe Internet puis relis la bibliothèque.':'Relis la bibliothèque locale puis exporte le diagnostic.'}
async function task(fn){if(busy)return;busy=true;buttons();try{await fn()}catch(e){$('phase').textContent='Opération non confirmée : '+String(e.message).slice(0,160)}finally{busy=false;buttons()}}
async function run(){if(!safe()||busy||attempted||navigator.onLine)return;attempted=true;await task(async()=>{$('phase').textContent='Contrôles automatiques hors connexion…';const checks=[];for(const f of [runResearchTests,runLibraryTests,runLibraryStorageTests,runTransportTests]){const r=await f();if(!safe()||navigator.onLine)throw Error('Contrôle interrompu');checks.push(...r.checks)}tests={checks,total:checks.length,passed:checks.filter(c=>c.ok===true).length};$('tests').textContent=tests.passed+'/'+tests.total+' contrôles réussis.';if(!passed())throw Error('Échec des contrôles');ledger=await load();showSaved();$('phase').textContent='Contrôles terminés. Réactive Internet pour rechercher.'})}
$('run').onclick=run;$('reload').onclick=()=>location.reload();
$('topic').onchange=()=>{clearPending();$('searchStatus').textContent='';offlineRead=null;if(ledger)showSaved();buttons()};
$('consent').onchange=buttons;
$('search').onclick=()=>{if($('search').disabled)return;const topic=$('topic').value;clearPending();offlineRead=null;live=null;controller=new AbortController();const own=controller;task(async()=>{try{$('searchStatus').textContent='Recherche en cours…';const result=await discoverDetailed({topic,consent:true,online:navigator.onLine,year:new Date().getUTCFullYear()},{active:()=>safe()&&navigator.onLine,signal:own.signal});if(!safe()||own.signal.aborted)throw Error('Interruption');const p=result.page;pending={page:p,fetchedAt:Date.now()};live={success:true,topic,transport:result.transport,returned:p.records.length,hitCount:p.hitCount,ignored:p.ignored,duplicates:p.duplicates,conflicts:p.conflicts};list('results',p.records);$('searchStatus').textContent=p.records.length+' référence(s) non évaluée(s), sur '+p.hitCount+' résultat(s) signalé(s).';$('phase').textContent='Conserve les références si tu le souhaites.'}catch(e){const f=failureInfo(e);live={success:false,topic,error:f.code,httpStatus:f.httpStatus};$('searchStatus').textContent='Recherche non confirmée : '+f.code+(f.httpStatus?' (HTTP '+f.httpStatus+')':'')+'. Bibliothèque précédente conservée.';$('phase').textContent='Vérifie Internet ou exporte le diagnostic hors connexion.'}finally{controller=null}})};
$('cancel').onclick=()=>controller?.abort();
$('save').onclick=()=>{if($('save').disabled)return;const candidate=pending,rev=ledger.revision;task(async()=>{const db=await openLibrary();try{const result=await storePage(db,{...candidate,expectedRevision:rev,explicit:true},{active:safe});ledger=await readLibrary(db);if(!safe()||JSON.stringify(ledger)!==JSON.stringify(result))throw Error('Écriture éventuellement terminée : relire');saveProof={topic:candidate.page.topic,revision:ledger.revision,count:candidate.page.records.length,rechecked:true};pending=null;showSaved();$('phase').textContent='Références conservées et relues. Coupe Internet.'}finally{db.close()}})};
$('read').onclick=()=>{if($('read').disabled)return;task(async()=>{ledger=await load();if(!safe()||navigator.onLine)throw Error('Lecture interrompue');const t=showSaved();offlineRead={topic:$('topic').value,status:t.status,count:t.records.length,revision:ledger.revision,offline:true};$('phase').textContent='Lecture hors connexion terminée. Exporte le diagnostic.'})};
$('export').onclick=()=>{if($('export').disabled)return;const d={version:VERSION,cache,tests,live,saveProof,offlineRead,libraryRevision:ledger?.revision??null,topicsSaved:ledger?.pages.length??null,networkAtEnd:navigator.onLine,interrupted:invalid,personalDataIncludedInQuery:false,publicationMetadataExported:false,scientificReviewCompleted:false,activePrescription:false};const u=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-R11D.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)};
window.addEventListener('offline',()=>{controller?.abort();buttons();if(!attempted)run();else guide()});
window.addEventListener('online',()=>{if(busy&&!passed())invalid=true;buttons();guide()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&busy){controller?.abort();invalid=true}buttons()});
navigator.serviceWorker?.addEventListener('controllerchange',()=>{invalid=true;controller?.abort();$('phase').textContent='Version changée : recharge en ligne.';buttons()});
async function setup(){try{const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}),c=navigator.serviceWorker.controller;if(!c||c.scriptURL!==new URL('./sw.js',location.href).href){$('phase').textContent='Recharge en ligne après installation du cache.';return}cache=await new Promise((ok,no)=>{const ch=new MessageChannel(),timer=setTimeout(()=>{ch.port1.close();no(Error('Audit sans réponse'))},30000);ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();ok(e.data)};c.postMessage('audit-r11d',[ch.port2])});$('cache').textContent=cache.passed+'/'+RESOURCES+' ressources vérifiées. '+(ready()?'Banc prêt.':'Cache incomplet.');if(reg.waiting){$('phase').textContent='Mise à jour disponible : fermer puis rouvrir en ligne.';return}guide();buttons();if(!navigator.onLine)run()}catch(e){$('phase').textContent=String(e.message)}}
buttons();setup();
