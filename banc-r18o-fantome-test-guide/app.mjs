import {createReader} from './client.mjs';
import {nextStep} from './flow.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const $=id=>document.getElementById(id);
const phases={demarrage:'Démarrage du lecteur local',ouverture:'Ouverture des archives locales', 'empreintes-archives':'Vérification des empreintes JSON et ZIP','empreintes-originaux':'Vérification des FIT ajoutés',catalogue:'Reconstruction du catalogue',archives:'Préparation des originaux historiques',inventaire:'Originaux inventoriés',geometrie:'Comparaison des géométries',relecture:'Relecture de contrôle','archives-finales':'Vérification finale des archives','originaux-finaux':'Vérification finale des FIT ajoutés',trace:'Contrôle du tracé original'};
const session=createReader({onPhase:(stage,i,n)=>{if(busy&&offline())$('status').textContent=(phases[stage]??'Lecture locale')+(Number.isInteger(i)&&Number.isInteger(n)?' : '+i+' / '+n:'…')},onTick:seconds=>{$('elapsed').textContent='Temps de lecture : '+seconds+' s. Tu peux interrompre sans modifier tes archives.'}});
let cacheReady=false,cacheBusy=false,supported=true,busy=false,epoch=0,report=null,candidates=[],day=localDay(Date.now());
const offline=()=>cacheReady&&!navigator.onLine&&!document.hidden&&localDay(Date.now())===day;
function clearPreview(){
 $('preview').hidden=true;$('route').removeAttribute('points');for(const id of ['start','end'])for(const a of ['cx','cy'])$(id).removeAttribute(a);$('details').textContent='';
}
function clearCandidates(){candidates=[];$('candidate').replaceChildren(new Option('Aucune référence',''));clearPreview()}
export function setCacheState(state){cacheReady=state.ready===true;cacheBusy=state.busy===true;supported=state.supported===true;if(!cacheReady){if(busy||report)stop();else $('status').textContent=cacheBusy?'Préparation du cache public.':'Aucune lecture commencée.'}else if(!busy&&!report)$('status').textContent='Cache vérifié.';refresh()}
function refresh(){
 const step=nextStep({supported,cacheReady,cacheBusy,online:navigator.onLine,visible:!document.hidden,busy,report,candidates:candidates.length});
 $('network').textContent=step.text;
 for(const id of ['prepareOffline','read','cancel','review','export'])$(id).disabled=step.action!==id;
 $('candidate').disabled=true;
}
function stop(){const wasReading=busy||report!==null;session.clear();epoch++;busy=false;report=null;clearCandidates();$('result').textContent='Aucun résultat conservé.';$('elapsed').textContent='';$('status').textContent=wasReading?'Lecture interrompue.':'Aucune lecture commencée.';refresh()}
function draw(trace){
 const points=trace.points,origin=points[0],cos=Math.cos(origin.lat*Math.PI/180),raw=points.map(p=>({x:((p.lon-origin.lon+540)%360-180)*cos,y:p.lat-origin.lat}));
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 for(const p of raw){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y)}
 const scale=Math.min(300/Math.max(maxX-minX,1e-8),220/Math.max(maxY-minY,1e-8)),xy=raw.map(p=>[170+(p.x-(minX+maxX)/2)*scale,130-(p.y-(minY+maxY)/2)*scale]);
 $('route').setAttribute('points',xy.map(p=>p.map(x=>x.toFixed(2)).join(',')).join(' '));
 for(const [id,p] of [['start',xy[0]],['end',xy.at(-1)]]){$(id).setAttribute('cx',p[0]);$(id).setAttribute('cy',p[1])}
 $('details').textContent=['Distance GPS observée : '+(trace.lengthM/1000).toFixed(2)+' km','Durée observée : '+Math.round(trace.elapsedS/60)+' min','Décalage des bornes : '+trace.startOffsetMs+' / '+trace.endOffsetMs+' ms','Original revérifié. Aucun parcours entier approuvé.'].join('\n');$('preview').hidden=false;
}
async function task(fn,kind){
 if(busy||!offline()||$(kind).disabled)return;
 const token=++epoch;busy=true;$('elapsed').textContent='Temps de lecture : 0 s';refresh();const active=()=>token===epoch&&offline();
 try{await fn(active)}catch(e){if(active()){
  session.clear();$('status').textContent=e.message==='timeout'?'Lecture arrêtée : délai maximal dépassé.':e.message.startsWith('worker-')?'Le lecteur local n’a pas démarré ou a été interrompu.':'Lecture refusée : historique ou référence non qualifiés.';
  if(kind==='review'&&report?.status==='read-success'){report.originalRecovered=false;report.reviewFailure=true;clearPreview()}
  else{clearCandidates();$('result').textContent='Aucun résultat conservé.';report={schema:'R18O-local-review-v1',status:e.message==='timeout'?'timeout':'read-refused',localHistoryRead:false,activePrescription:false,privateValuesExported:false}}
 }}
 finally{if(token===epoch){busy=false;refresh();$('elapsed').textContent=''}}
}
$('read').onclick=()=>task(async active=>{
 report=null;clearCandidates();$('result').textContent='';$('status').textContent='Vérification des archives…';
 const r=await session.run();if(!active())return;
 report={...r.summary,schema:'R18O-local-review-v1',originalRecovered:false};candidates=r.candidates??[];
 for(let i=0;i<candidates.length;i++){const c=candidates[i];$('candidate').append(new Option('Candidate '+(i+1)+' — '+(c.observedLengthM/1000).toFixed(1)+' km, '+Math.round(c.observedElapsedS/60)+' min',String(i)))}
 if(candidates.length)$('candidate').value='0';
 $('result').textContent=['Activités uniques : '+report.activities,'Sorties route : '+report.roadActivities,'Candidats sans lacune GPS : '+report.pairScreen.candidates,'Couples de géométrie potentiellement identique : '+report.pairScreen.potentialSameDirection,'Inventaires complets : '+report.fullInventories,'Aucun parcours entier approuvé.'].join('\n');$('status').textContent='Inventaire terminé. Aucun fichier modifié.';
},'read');
$('review').onclick=()=>task(async active=>{
 const c=candidates[Number($('candidate').value)];if(!c)return;
 clearPreview();report.originalRecovered=false;$('status').textContent='Vérification de la référence…';
 const r=await session.prepare(c.id);if(!active())return;
 draw(r.trace);report.originalRecovered=true;report.reviewPrepared=r.status==='review-required';report.exactRecordedBoundaries=r.exactRecordedBoundaries;$('status').textContent='Original retrouvé. Consultation uniquement.';
},'review');
$('cancel').onclick=stop;
$('export').onclick=()=>{if(!report||busy||!offline()||$('export').disabled)return;const u=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-R18O-fantome.json';a.click();$('status').textContent='Export déclenché. Vérifie le téléchargement.';setTimeout(()=>URL.revokeObjectURL(u),1000)};
window.addEventListener('online',stop);window.addEventListener('offline',refresh);window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else refresh()});setInterval(()=>{const d=localDay(Date.now());if(d!==day){day=d;stop()}},1000);$('status').textContent='R18O-P1 prêt.';refresh();
