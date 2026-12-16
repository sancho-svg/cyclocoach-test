import {inspectExistingConfirmations} from '../banc-r15u-lecture-reelle/reader.mjs';
import {confirmationPreview,confirmRecentLocal,publicSummary} from './confirm.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const $=id=>document.getElementById(id);
let ready=false,running=false,epoch=0,calendar=null,preview=null,diagnostic=null,writing=false,needsReload=false;
const selected=()=>Array.from($('days').querySelectorAll('input:checked')).map(x=>x.value);
const offline=()=>!navigator.onLine&&!document.hidden;
const fresh=()=>calendar&&preview&&preview.asOf===localDay(Date.now())&&!needsReload;
function refresh(){
 $('network').textContent=navigator.onLine?'Internet actif — couper avant la lecture':'Hors connexion';
 $('run').disabled=!ready||running||!offline();
 $('cancel').disabled=!running||writing;
 const enable=!!(fresh()&&offline()&&!running);
 for(const x of $('days').querySelectorAll('input'))x.disabled=!enable;
 $('attest').disabled=!enable||selected().length===0;
 $('save').disabled=!enable||!calendar.confirmationStorePresent||!selected().length||!$('attest').checked;
 $('export').disabled=running||!diagnostic;
}
function clearSelection(){$('attest').checked=false;$('days').replaceChildren();calendar=null;preview=null}
function render(c,p){
 calendar=c;preview=p;needsReload=false;$('attest').checked=false;$('days').replaceChildren();
 $('coverage').textContent=p.confirmedDays+' / 42 journées confirmées ; '+p.unknownDays+' restantes. Les sept derniers jours sont affichés, sans présélection.';
 const labels={'confirmed-with-activity':'Confirmée avec activité','confirmed-no-cycling':'Confirmée sans vélo','reconfirm':'Confirmation à vérifier de nouveau','recorded-unconfirmed':'Activité(s) enregistrée(s), journée non confirmée','unknown':'Aucune activité enregistrée, journée inconnue'};
 for(const r of p.rows){
  const line=document.createElement('label');
  if(r.selectable){const box=document.createElement('input');box.type='checkbox';box.value=r.date;box.onchange=()=>{$('attest').checked=false;refresh()};line.append(box)}
  const text=document.createElement('span');text.textContent=new Date(r.date+'T12:00:00Z').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Paris'})+' — '+labels[r.status]+' — '+r.recordedSessions+' activité(s) connue(s).';line.append(text);$('days').append(line);
 }
 if(!c.confirmationStorePresent)$('coverage').textContent+=' Registre existant absent : écriture désactivée.';
}
function diag(status,extra={}){return {...(preview?publicSummary(preview):{}),schema:'R15X-P1-diagnostic-v1',status,localHistoryRead:!!preview,privateValuesExported:false,activePrescription:false,networkAtEnd:navigator.onLine,...extra}}
$('run').onclick=async()=>{
 if(!ready||running||!offline())return;
 const token=++epoch,now=Date.now();running=true;writing=false;needsReload=false;diagnostic=null;clearSelection();$('coverage').textContent='Lecture en cours…';$('phase').textContent='Vérification des fichiers FIT…';refresh();
 const active=()=>token===epoch&&running&&offline()&&localDay(Date.now())===localDay(now);
 try{
  const c=await inspectExistingConfirmations(now,{active,progress:(i,n)=>{if(active()&&Number.isFinite(i)&&Number.isFinite(n))$('phase').textContent='FIT vérifiés : '+i+' / '+n}});
  if(!active())return;
  render(c,confirmationPreview(c,now));diagnostic=diag('read-success',{confirmationWritten:false,postWriteVerified:false,addedDays:0});
  $('phase').textContent='Lecture terminée. Aucune confirmation modifiée.';
 }catch(e){if(token!==epoch)return;$('coverage').textContent='Historique non qualifié.';$('phase').textContent='Lecture non aboutie : '+String(e.message).slice(0,160);diagnostic=diag('read-refused',{confirmationWritten:false})}
 finally{if(token===epoch){running=false;refresh()}}
};
$('save').onclick=async()=>{
 if(running||!fresh()||!offline()||!calendar.confirmationStorePresent||!$('attest').checked)return;
 const dates=selected();if(!dates.length)return;
 const previous=preview.confirmedDays,token=++epoch,now=Date.now(),cmd={explicit:true,expectedRevision:preview.revision,asOf:preview.asOf,dates};running=true;writing=true;diagnostic=null;$('phase').textContent='Contrôle avant enregistrement…';refresh();
 const active=()=>token===epoch&&running&&offline()&&localDay(Date.now())===localDay(now);
 try{
  const r=await confirmRecentLocal(calendar,cmd,{active,progress:(i,n)=>{if(active()&&Number.isFinite(i)&&Number.isFinite(n))$('phase').textContent='FIT vérifiés : '+i+' / '+n}});
  if(r.postWriteVerified&&active()){
   render(r.calendar,confirmationPreview(r.calendar,Date.now()));diagnostic=diag('write-verified',{confirmationWritten:true,postWriteVerified:true,addedDays:preview.confirmedDays-previous});
   $('phase').textContent='Confirmations ajoutées et relues. Les autres journées sont conservées.';
  }else{
   needsReload=true;diagnostic=diag('write-review-required',{confirmationWritten:r.committed===true,postWriteVerified:false,addedDays:null});$('phase').textContent='Écriture achevée, vérification à reprendre. Relis le registre avant toute autre action.';
  }
 }catch(e){needsReload=true;diagnostic=diag('write-refused',{confirmationWritten:false,postWriteVerified:false});$('phase').textContent='Enregistrement non confirmé. Relis le registre avant toute autre action.'}
 finally{running=false;writing=false;$('attest').checked=false;refresh()}
};
$('cancel').onclick=()=>{if(running&&!writing){epoch++;running=false;clearSelection();diagnostic=diag('interrupted',{confirmationWritten:false});$('phase').textContent='Lecture interrompue.';refresh()}};
$('attest').onchange=refresh;
$('export').onclick=()=>{if(!diagnostic||running)return;const u=URL.createObjectURL(new Blob([JSON.stringify(diagnostic,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-R15X-confirmations.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);$('exportState').textContent='Téléchargement demandé.'};
window.addEventListener('online',()=>{if(running&&!writing)$('cancel').click();refresh()});
window.addEventListener('offline',refresh);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&running&&!writing)$('cancel').click();refresh()});
ready=true;$('module').textContent='R15X-P1 prêt.';refresh();
