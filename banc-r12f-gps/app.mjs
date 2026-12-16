import {parseGPX,MAX_BYTES} from '../h5d810/h6g3g6c46-gpx.mjs';
import {runMatchingTests} from '../banc-r12a-gps/tests.mjs';
import {replayTrace} from '../banc-r12b-gpx/replay.mjs';
import {runReplayTests} from '../banc-r12b-gpx/tests.mjs';
import {createAcquisition} from '../banc-r12e-qualite/acquisition.mjs';
import {runAcquisitionTests} from '../banc-r12e-qualite/acquisition-tests.mjs';
import {runQualityTests} from '../banc-r12e-qualite/tests.mjs';
const $=id=>document.getElementById(id),VERSION='R12F-v1',N=11,EXPECTED=63;
let cache=null,tests=null,bytes=null,parsed=null,digest=null,replay=null,traceStatus='not-selected',busy=false,invalid=false,last=null,acq=null,live=null,bankStop=null,timer=null,liveStartedAt=null;
const ready=()=>cache?.ok&&cache.version===VERSION&&cache.passed===N&&cache.total===N;
const safe=()=>ready()&&!navigator.onLine&&!document.hidden&&!invalid;
const passed=()=>tests?.passed===EXPECTED&&tests.total===EXPECTED;
const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
function buttons(){const running=acq?.summary().running===true,ok=safe()&&!busy&&!running;$('run').disabled=!ok||passed();$('file').disabled=!ok||!passed();$('item').disabled=!ok||!parsed;$('replay').disabled=!ok||!parsed||!passed();$('export').disabled=busy||running||!last||document.hidden;$('liveStart').disabled=!ok||!passed()||traceStatus!=='replay-complete'||!navigator.geolocation||!!acq;$('liveStop').disabled=!running}
function snapshot(){if(!ready()||!tests)return;last={version:VERSION,cache,tests,traceStatus,replay,live,bankStop,networkAtEnd:navigator.onLine,interrupted:invalid||live?.stopReason==='conditions-changed',originalFileModified:false,coordinatesExported:false,routeGuidanceActive:false,gpsAccuracyValidated:false}}
async function run(){if(!safe()||busy||passed())return;busy=true;buttons();try{const checks=[...runMatchingTests().checks,...runReplayTests().checks,...runAcquisitionTests().checks,...runQualityTests().checks];tests={checks,passed:checks.filter(c=>c.ok===true).length,total:checks.length};$('status').textContent=tests.passed+'/'+tests.total+' contrôles réussis.';$('phase').textContent=passed()?'Contrôles terminés. Choisis éventuellement un GPX existant, ou exporte le diagnostic.':'Échec : aucun replay réel autorisé.';snapshot()}finally{busy=false;buttons()}}
$('reload').onclick=()=>location.reload();$('run').onclick=run;
$('file').onchange=async()=>{if(!safe()||busy||acq?.summary().running||!passed())return;clearLive();const f=$('file').files[0];bytes=null;parsed=null;digest=null;replay=null;traceStatus='not-selected';$('item').replaceChildren();$('result').textContent='Aucune trace choisie.';if(!f){snapshot();buttons();return}busy=true;buttons();try{if(f.size<=0||f.size>MAX_BYTES)throw Error('Taille non admissible');const b=new Uint8Array(await f.arrayBuffer());if(!safe())throw Error('Interruption');const h=await sha(b),p=parseGPX(b);if(!safe()||await sha(b)!==h)throw Error('Lecture non confirmée');bytes=b;parsed=p;digest=h;traceStatus='parsed';for(let i=0;i<p.items.length;i++){const x=p.items[i],o=document.createElement('option');o.value=String(i);o.textContent=(x.type==='trace'?'Trace':'Itinéraire')+' '+(i+1)+(x.name?' — '+x.name:'');$('item').append(o)}$('result').textContent='GPX lu sans écriture. Choisis la trace puis lance le replay fictif.'}catch{traceStatus='parse-refused';$('result').textContent='GPX non admissible ou lecture interrompue ; original inchangé.'}finally{snapshot();busy=false;buttons()}};
$('item').onchange=()=>{if(acq?.summary().running)return;clearLive();replay=null;traceStatus='parsed';$('result').textContent='Trace sélectionnée ; lancer le replay fictif.';snapshot();buttons()};
$('replay').onclick=async()=>{if(!safe()||busy||acq?.summary().running||!parsed||!bytes||!passed())return;clearLive();busy=true;buttons();replay=null;try{const item=parsed.items[Number($('item').value)];const r=replayTrace(item);if(!safe()||await sha(bytes)!==digest||!safe())throw Error('Interruption');replay=r;traceStatus='replay-complete';$('result').textContent=r.windows+' fenêtre(s), '+r.observations+' positions fictives.\n'+r.matched+' rapprochées ; '+r.ambiguous+' ambiguës ; '+r.review+' à réexaminer ; '+r.offTrace+' hors trace ; '+r.rejected+' rejetées.\nLes autres observations correspondent à l’acquisition. Ce résultat ne valide pas le GPS réel ni la navigation.'}catch{traceStatus='replay-refused';$('result').textContent='Trace non admissible à ce prototype (notamment itinéraire non routé, segments discontinus ou points trop espacés). Aucun raccord inventé. Original inchangé.'}finally{snapshot();busy=false;buttons()}};
function clearLive(){
 if(timer!==null){clearInterval(timer);timer=null}
 acq=null;live=null;bankStop=null;liveStartedAt=null;$('liveStatus').textContent='GPS non démarré.';$('liveCounts').textContent='';$('qualityCounts').textContent='';
}
function stopLive(reason,interruption=false){
 if(!acq?.summary().running)return;
 bankStop=reason;if(interruption)acq.interrupt();else acq.stop();
}
function updateLive(s){
 if(!acq)return;
 live=acq.summary();
 const labels={waiting:'En attente du GPS…','invalid-fix':'Position trop ancienne ou trop imprécise.','gps-jump':'Saut GPS rejeté.',acquiring:'Acquisition en cours.',reacquiring:'Nouvelle acquisition en cours.','matched-shadow':'Rapprochement expérimental avec la trace.','off-trace':'Position reçue, hors de la trace choisie.',ambiguous:'Plusieurs portions possibles.','progress-review':'Progression à réexaminer.','rejoin-review':'Raccordement à réexaminer.','no-fix':'Aucune position récente disponible.',stopped:'GPS arrêté.'};
 $('liveStatus').textContent=(labels[s.kind]??'État incertain.')+(live.running?'':live.stopReason==='permission-denied'?' Permission refusée.':'');
 $('liveCounts').textContent=live.callbacks+' relevé(s) GPS reçu(s) ; '+(live.matching?.confirmed??0)+' rapprochement(s) expérimental(aux). Aucun guidage.';
 const m=live.matching,q=m?.quality;
 const codes={'coordinate-invalid':'Coordonnées invalides','clock-invalid':'Horloge invalide','timestamp-invalid':'Horodatage invalide','future-fix':'Relevé futur','stale-fix':'Relevé ancien','accuracy-invalid':'Précision absente ou invalide','accuracy-insufficient':'Précision annoncée insuffisante','timestamp-non-increasing':'Horodatage répété ou décroissant','gps-jump':'Saut GPS','unclassified':'Non classé'};
 $('qualityCounts').textContent=q?'Positions acceptées : '+m.accepted+' ; rejetées : '+m.rejected+'\n'+Object.entries(q.rejectedByReason).filter(([,n])=>n>0).map(([k,n])=>(codes[k]??'Non classé')+' : '+n).join('\n')+'\nComptages '+(q.countsConsistent&&m.accepted+m.rejected===live.callbacks?'cohérents.':'à vérifier.')+' Précision géographique non validée.':'';
 if(!live.running&&timer!==null){clearInterval(timer);timer=null}
 snapshot();buttons();
}
$('liveStart').onclick=()=>{
 if(!safe()||busy||acq||!parsed||traceStatus!=='replay-complete'||!passed()||!navigator.geolocation)return;
 try{
  bankStop=null;liveStartedAt=performance.now();
  acq=createAcquisition(parsed.items[Number($('item').value)],{geo:navigator.geolocation,active:safe,onStatus:updateLive});
  acq.start(true);
  if(acq.summary().running)timer=setInterval(()=>{if(!acq?.summary().running)return;acq.tick();if(acq.summary().running&&performance.now()-liveStartedAt>=120000)stopLive('test-duration')},250);
 }catch{if(acq?.summary().running)stopLive('start-error');$('liveStatus').textContent='Démarrage GPS non confirmé.';snapshot();buttons()}
};
$('liveStop').onclick=()=>stopLive('user-stop');
$('export').onclick=()=>{if(!last||busy||acq?.summary().running||document.hidden)return;const d={...last,exportedOnline:navigator.onLine},u=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-R12F.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)};
function invalidate(){if(acq?.summary().running)stopLive('conditions-changed',true);if(busy)invalid=true;buttons();$('phase').textContent='Conditions modifiées. Dernier diagnostic conservé tant que la page reste ouverte.'}
window.addEventListener('online',invalidate);window.addEventListener('offline',()=>{buttons();if(!tests)run()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&(busy||acq?.summary().running))invalidate();else buttons()});
window.addEventListener('pagehide',()=>stopLive('page-hidden',true));
navigator.serviceWorker?.addEventListener('controllerchange',()=>{invalid=true;invalidate()});
async function setup(){try{const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}),c=navigator.serviceWorker.controller;if(!c||c.scriptURL!==new URL('./sw.js',location.href).href){$('phase').textContent='Recharge en ligne après installation.';return}cache=await new Promise((ok,no)=>{const ch=new MessageChannel(),timer=setTimeout(()=>{ch.port1.close();no(Error('Audit sans réponse'))},30000);ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();ok(e.data)};c.postMessage('audit-r12f',[ch.port2])});$('cache').textContent=cache.passed+'/'+N+' ressources vérifiées. '+(ready()?'Banc prêt.':'Cache incomplet.');if(reg.waiting){invalid=true;$('phase').textContent='Mise à jour : fermer puis rouvrir en ligne.';buttons();return}$('phase').textContent='Coupe Internet pour lancer les contrôles.';buttons();if(!navigator.onLine)run()}catch{$('phase').textContent='Cache non confirmé. Recharger en ligne.'}}
buttons();setup();
