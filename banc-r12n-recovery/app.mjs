import {parseGPX,MAX_BYTES} from '../h5d810/h6g3g6c46-gpx.mjs';
import {runMatchingTests} from '../banc-r12a-gps/tests.mjs';
import {runDirectionTests} from '../banc-r12h-sens/tests.mjs';
import {runDirectionReplayTests} from '../banc-r12j-replay-direction/tests.mjs';
import {runCoverageTests} from '../banc-r12l-replay/tests.mjs';
import {runPartialTests} from '../banc-r12m-replay/tests.mjs';
import {runRecoveryTests} from './tests.mjs';
const $=id=>document.getElementById(id),VERSION='R12N-v1',N=21,EXPECTED=73;
let cache=null,tests=null,bytes=null,parsed=null,digest=null,replay=null,partial=null,coverage=null,failureCode=null,traceStatus='not-selected',busy=false,invalid=false,last=null,cancelWorker=null;
const ready=()=>cache?.ok&&cache.version===VERSION&&cache.passed===N&&cache.total===N;
const safe=()=>ready()&&!navigator.onLine&&!document.hidden&&!invalid;
const passed=()=>tests?.passed===EXPECTED&&tests.total===EXPECTED;
const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
function buttons(){const ok=safe()&&!busy;$('run').disabled=!ok||passed();$('file').disabled=!ok||!passed();$('item').disabled=!ok||!parsed;$('replay').disabled=!ok||!parsed||!passed();$('export').disabled=busy||!last||document.hidden;$('cancel').disabled=!cancelWorker}
function snapshot(){if(!ready()||!tests)return;last={version:VERSION,cache,tests,traceStatus,replay,partial,coverage,failureCode,networkAtEnd:navigator.onLine,interrupted:invalid,originalFileModified:false,coordinatesExported:false,routeGuidanceActive:false,gpsAccuracyValidated:false}}
async function run(){if(!safe()||busy||passed())return;busy=true;buttons();try{const checks=[...runMatchingTests().checks,...runDirectionTests().checks,...runDirectionReplayTests().checks,...runCoverageTests().checks,...runPartialTests().checks,...runRecoveryTests().checks];tests={checks,passed:checks.filter(c=>c.ok===true).length,total:checks.length};$('status').textContent=tests.passed+'/'+tests.total+' contrôles réussis.';$('phase').textContent=passed()?'Contrôles terminés. Choisis éventuellement un GPX existant, ou exporte le diagnostic.':'Échec : aucun replay réel autorisé.';snapshot()}finally{busy=false;buttons()}}
$('reload').onclick=()=>location.reload();$('run').onclick=run;
$('file').onchange=async()=>{if(!safe()||busy||!passed())return;const f=$('file').files[0];bytes=null;parsed=null;digest=null;replay=null;partial=null;coverage=null;failureCode=null;traceStatus='not-selected';$('item').replaceChildren();$('result').textContent='Aucune trace choisie.';if(!f){snapshot();buttons();return}busy=true;buttons();try{if(f.size<=0||f.size>MAX_BYTES)throw Error('Taille non admissible');const b=new Uint8Array(await f.arrayBuffer());if(!safe())throw Error('Interruption');const h=await sha(b),p=parseGPX(b);if(!safe()||await sha(b)!==h)throw Error('Lecture non confirmée');bytes=b;parsed=p;digest=h;traceStatus='parsed';for(let i=0;i<p.items.length;i++){const x=p.items[i],o=document.createElement('option');o.value=String(i);o.textContent=(x.type==='trace'?'Trace':'Itinéraire')+' '+(i+1)+(x.name?' — '+x.name:'');$('item').append(o)}$('result').textContent='GPX lu sans écriture. Choisis la trace puis lance le replay fictif.'}catch{traceStatus='parse-refused';$('result').textContent='GPX non admissible ou lecture interrompue ; original inchangé.'}finally{snapshot();busy=false;buttons()}};
$('item').onchange=()=>{replay=null;partial=null;coverage=null;failureCode=null;traceStatus='parsed';$('result').textContent='Trace sélectionnée ; lancer l’analyse dans les deux sens.';snapshot();buttons()};
function runWorker(item){
 return new Promise((ok,no)=>{
  let w=null,timer=null,settled=false;
  const finish=(result,error)=>{if(settled)return;settled=true;if(timer!==null)clearTimeout(timer);w?.terminate();cancelWorker=null;buttons();error?no(Error(error)):ok(result)};
  try{
   w=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
   cancelWorker=()=>finish(null,'cancelled');buttons();
   w.onmessage=e=>{const x=e.data,c=x?.coverage,r=x?.result,p=x?.partial;
    if(p!==null&&(p?.schema!=='R12N-partial-v1'||p.coordinatesExported!==false||p.routeGuidanceActive!==false||p.directionProven!==false||p.crossFragmentAmbiguityValidated!==false||p.continuityAcrossResetsProven!==false)){finish(null,'worker-error');return}
    if(x?.ok===true&&c?.schema==='R12L-coverage-v1'&&c.coordinatesExported===false&&c.originalModified===false&&c.routeGuidanceActive===false&&((c.eligible===false&&r===null)||(c.eligible===true&&r?.schema==='R12N-direction-replay-v1'&&r.syntheticPositions===true&&r.coordinatesExported===false&&r.directionProven===false&&r.continuityAcrossResetsProven===false&&r.routeGuidanceActive===false)))finish(x,null);
    else finish(null,['engine-error','coverage-error'].includes(x?.code)?x.code:'worker-error')};
   w.onerror=e=>{e.preventDefault();finish(null,'worker-error')};
   w.onmessageerror=()=>finish(null,'worker-error');
   timer=setTimeout(()=>finish(null,'timeout'),30000);w.postMessage({item});
  }catch{finish(null,'worker-error')}
 });
}
$('cancel').onclick=()=>cancelWorker?.();
$('replay').onclick=async()=>{
 if(!safe()||busy||!parsed||!bytes||!passed())return;
 busy=true;replay=null;partial=null;coverage=null;failureCode=null;traceStatus='replay-running';buttons();
 $('result').textContent='Calcul local en cours, dans les deux sens. Tu peux annuler.';
 try{
  const item=parsed.items[Number($('item').value)],out=await runWorker(item),r=out.result;
  if(!safe())throw Error('interrupted');if(await sha(bytes)!==digest)throw Error('integrity-error');if(!safe())throw Error('interrupted');
  coverage=out.coverage;partial=out.partial;
  if(partial?.status==='partial-complete'){
   traceStatus='partial-complete';
   $('result').textContent='Simulation partielle terminée : '+partial.testedFragments+'/'+partial.fragments+' fragments ; '+partial.testedEdges+' liaisons courtes simulées ; '+partial.omittedSparseEdges+' lacunes non franchies ; '+partial.omittedShortEdges+' liaisons courtes non simulées. Aucun guidage validé, ambiguïtés entre fragments non testées. Réacquisitions locales : '+Object.values(partial.modes).map(x=>x.localReacquisitions).join(' / ')+' (sens normal / inverse). Continuité après réacquisition non prouvée.';
   return;
  }
  if(!coverage.eligible){
   traceStatus='coverage-only';
   const reasons={'sparse-edges':'Points trop espacés pour le replay intégral (plus de 500 m).','multiple-segments':'Plusieurs segments : aucun raccord supposé.','route-only':'Itinéraire non routé : aucune route supposée.','extent-limit':'Zone hors limites du moteur actuel.','replay-limit':'Trace trop longue pour le replay intégral.','invalid-geometry':'Géométrie non admissible.','model-refused':'Modèle de rapprochement non admissible.'};
   $('result').textContent='Analyse géométrique terminée. '+(reasons[coverage.status]||'Replay non admissible.')+'\n'+coverage.sparseEdges+' liaison(s) trop espacée(s), '+coverage.shortEdges+' liaison(s) courtes, '+coverage.duplicateEdges+' doublon(s). Original inchangé. Aucun guidage validé.';
   return;
  }
  replay=r;traceStatus='replay-complete';
  const lines=Object.entries(r.modes).map(([k,x])=>(k==='forward'?'Sens du GPX':'Sens inverse')+' : '+x.observations+' positions fictives ; '+x.expectedDirection+' sens attendu ; '+x.oppositeDirection+' sens opposé ; '+x.undeterminedMatched+' sens indéterminé sur la trace ; '+x.unmatched+' non rapprochées (dont '+x.ambiguous+' ambiguës).');
  $('result').textContent=lines.join('\n\n')+'\n\nReplay complet échantillonné, pas une validation GPS réelle. Continuité après réacquisition non prouvée.';
 }catch(e){
  const code=invalid?'interrupted':e.message;failureCode=['cancelled','timeout','interrupted','engine-error','coverage-error','worker-error','integrity-error'].includes(code)?code:'unknown-error';
  traceStatus=code==='cancelled'?'replay-cancelled':code==='timeout'?'replay-timeout':code==='interrupted'?'replay-interrupted':'replay-refused';
  $('result').textContent=traceStatus==='replay-cancelled'?'Calcul annulé.':traceStatus==='replay-timeout'?'Calcul arrêté à la limite de 30 secondes.':traceStatus==='replay-interrupted'?'Conditions modifiées : calcul interrompu.':'Calcul non confirmé : '+failureCode+'.';
 }finally{snapshot();busy=false;buttons()}
};
$('export').onclick=()=>{if(!last||busy||document.hidden)return;const d={...last,exportedOnline:navigator.onLine},u=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-R12N.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)};
function invalidate(){if(busy){invalid=true;cancelWorker?.()}buttons();$('phase').textContent='Conditions modifiées. Dernier diagnostic conservé tant que la page reste ouverte.'}
window.addEventListener('pagehide',()=>{if(busy){invalid=true;cancelWorker?.()}});
window.addEventListener('online',invalidate);window.addEventListener('offline',()=>{buttons();if(!tests)run()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&busy)invalidate();else buttons()});
navigator.serviceWorker?.addEventListener('controllerchange',()=>{invalid=true;invalidate()});
async function setup(){try{const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}),c=navigator.serviceWorker.controller;if(!c||c.scriptURL!==new URL('./sw.js',location.href).href){$('phase').textContent='Recharge en ligne après installation.';return}cache=await new Promise((ok,no)=>{const ch=new MessageChannel(),timer=setTimeout(()=>{ch.port1.close();no(Error('Audit sans réponse'))},30000);ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();ok(e.data)};c.postMessage('audit-r12n',[ch.port2])});$('cache').textContent=cache.passed+'/'+N+' ressources vérifiées. '+(ready()?'Banc prêt.':'Cache incomplet.');if(reg.waiting){invalid=true;$('phase').textContent='Mise à jour : fermer puis rouvrir en ligne.';buttons();return}$('phase').textContent='Coupe Internet pour lancer les contrôles.';buttons();if(!navigator.onLine)run()}catch{$('phase').textContent='Cache non confirmé. Recharger en ligne.'}}
buttons();setup();
