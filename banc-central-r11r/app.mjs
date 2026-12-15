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
import {validateBatch,mayStart,existingObservation,runCentralTests} from '../banc-central/central.mjs';
import {previewCoach,runGroupTests} from '../banc-central/sport.mjs';
import {runScienceTests,inspectScience,explainPreview,referencesText} from '../banc-central/science-r10v.mjs';
import {inspectGroup,confirmGroup} from '../banc-central/group.mjs';
import {inspectMemory,memoryPreview,writeMemory} from '../banc-central/memory-r10y.mjs';
import {runMemoryTests} from '../banc-central/memory-r10y-tests.mjs';
import {runSolutionTests} from '../banc-r10w-solutions/solutions.mjs';
import {runLedgerTests,runStorageTests} from '../banc-r10w-solutions/ledger-tests.mjs';
import {inspectMemoryBackup,restoreMemory} from '../banc-central/restore-r10z.mjs';
import {runRestoreTests} from '../banc-central/restore-r10z-tests.mjs';
import {encodeBackup} from '../banc-r10w-solutions/ledger.mjs';
import {attachDocumentaryContext,documentaryCatalog,runDocumentaryTests} from '../banc-r11g-science/documentary.mjs';
import {runReferenceTests} from '../banc-r11f-referentiel/cadence.mjs';
import {runScreeningTests} from '../banc-r11e-evaluation/tests.mjs';
import {inspectBibliography,describeOverview} from '../banc-central-r11h/bibliography.mjs';
import {runBridgeTests} from '../banc-central-r11h/tests.mjs';
import {fromVerifiedGroup,publicDuration} from '../banc-r11i-durees/duration.mjs';
import {runDurationTests} from '../banc-r11i-durees/tests.mjs';
import {createTrace,runTraceTests} from '../banc-central-r11k/trace.mjs';
import {scenarioView,captureDiagnostic,exportDiagnostic,runBridgeMTests} from './bridge.mjs';
import {runScenarioTests} from '../banc-r11l-dose/tests.mjs';
import {availabilityView} from '../banc-r11n-disponibilites/availability.mjs';
import {runAvailabilityTests,runAvailabilityStorageTests} from '../banc-r11n-disponibilites/tests.mjs';
import {inspectAvailability,overview,gateScenario,saveSelection,runIntegrationTests} from '../banc-central-r11p/availability-ui.mjs';
import {fromVerifiedPlanning,publicPlanning} from '../banc-r11q-planning/planning.mjs';
import {runPlanningTests} from '../banc-r11q-planning/tests.mjs';
async function runTests(){const checks=[...(await prior()).checks,...priorD().checks,...priorC().checks,...priorE().checks,...(await priorF()).checks,...priorG().checks,...priorH().checks,...priorI().checks,...priorJ().checks,...priorK().checks,...priorL().checks,...priorM().checks,...priorN().checks,...(await priorO()).checks,...(await priorP()).checks,...(await priorQ()).checks,...priorR().checks,...(await priorS()).checks,...(await runCentralTests()).checks,...runGroupTests().checks,...runScienceTests().checks,...runSolutionTests().checks,...(await runLedgerTests()).checks,...(await runStorageTests()).checks,...(await runMemoryTests()).checks,...(await runRestoreTests()).checks,...runScreeningTests().checks,...runReferenceTests().checks,...runDocumentaryTests().checks,...runBridgeTests().checks,...runDurationTests().checks,...runTraceTests().checks,...runScenarioTests().checks,...runBridgeMTests().checks,...runAvailabilityTests().checks,...(await runAvailabilityStorageTests()).checks,...runIntegrationTests().checks,...runPlanningTests().checks];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
import {displayJournal,saveToday} from '../banc-r10s-wellbeing-journal/bridge.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const $=id=>document.getElementById(id),keys=['fatigue','legs','sleep','stress','health'];
let cache=null,simulation=null,report=null,state=null,running=false,invalid=false,attempted=false,refusal=null;
const ready=()=>cache?.ok===true&&cache.passed===228&&cache.total===228&&cache.version==='central-r11r-v2',safe=()=>ready()&&!navigator.onLine&&!document.hidden&&!invalid;
let bibliography=null,trace=createTrace(),lastDiagnostic=null,validationTrace=null,availability=null,availabilityDate=null;
let backupTicket=null;
const clearBackup=()=>{backupTicket=null;$('trialRestore').disabled=true;};
const memoryIds=['terrain','trialDate','trialAction','trialGoal','trialEnvironment','trialTerrain','trialOutcome','trialQuality','trialSelect','trialAdd','trialCorrect','trialRemove','trialBackup','trialBackupFile','trialCheckBackup','trialRestore'];
const values=()=>Object.fromEntries(keys.map(k=>[k,$(k).value]));
function resetFeel(){for(const k of keys)$(k).value='unknown'}
function buttons(){
 const ok=ready()&&!navigator.onLine&&!document.hidden;
 $('network').textContent=navigator.onLine?'Internet actif — couper pour lancer la validation':'Hors connexion';
 $('run').disabled=running||!ok;$('cancel').disabled=!running;$('export').disabled=running||document.hidden||!lastDiagnostic;$('reload').disabled=running;
 const edit=!!state&&ok&&!running&&!invalid&&state.date===localDay(Date.now());
 for(const k of [...keys,'feel','save','remove','loadToday'])$(k).disabled=!edit;
 for(const k of ['allDays','confirmDays','goal','environment','weather','currentFeel','coachPreview'])$(k).disabled=!edit;
 for(const e of $('calendarDays').querySelectorAll('input'))e.disabled=!edit;
 for(const k of memoryIds)$(k).disabled=!edit;
 const avEdit=edit&&availability!==null&&availabilityDate===localDay(Date.now());$('saveAvailability').disabled=!avEdit;for(const i of $('availabilityDays').querySelectorAll('input'))i.disabled=!avEdit||i.dataset.editable!=='true';
 $('trialRestore').disabled=!edit||!backupTicket||backupTicket.ticket.expectedRevision!==state.memory?.revision;
 if(edit){const selected=state.memory?.records.some(x=>x.id===$('trialSelect').value);$('trialCorrect').disabled=!selected;$('trialRemove').disabled=!selected;}
 if(edit){const has=!!existingObservation(state);$('remove').disabled=!has;$('loadToday').disabled=!has}
}
function invalidate(){$('planningPreview').textContent='Contexte à relire.';availability=null;availabilityDate=null;$('availabilityDays').replaceChildren();$('availabilityStatus').textContent='Contexte à relire.';$('durationReference').textContent='';bibliography=null;$('bibliography').textContent='';clearBackup();$('trialSelect').replaceChildren();$('memoryStatus').textContent='';$('calendarDays').replaceChildren();$('coachResult').textContent='';$('currentFeel').checked=false;if(running)invalid=true;report=null;state=null;resetFeel();$('journalStatus').textContent='';$('result').textContent='';$('phase').textContent='Conditions modifiées. Contexte sportif invalidé ; dernier diagnostic conservé, export possible. Relancer hors connexion si nécessaire.';buttons()}
async function task(f,validation=false){running=true;invalid=false;refusal=null;trace=createTrace();trace.mark('other-action');buttons();try{await f()}catch(e){trace.fail(e,invalid);state=null;report=null;refusal=invalid?'interrupted':'refused';$('phase').textContent='Validation non terminée : '+String(e.message).slice(0,160)}finally{if(validation)validationTrace=trace.snapshot();if(simulation&&ready()){const snap=captureDiagnostic({version:'central-r11r-v2',cache,simulation,report,refusal,trace:trace.snapshot(),validationTrace,networkAtEnd:navigator.onLine,interrupted:invalid});if(snap)lastDiagnostic=snap}running=false;buttons()}}
function showPlanning(s){
 const host=$('planningPreview');host.replaceChildren();
 const unavailable={planningEvaluated:false,plannedSlots:null,planningDatesExported:false,planningPrescribed:false,futureFeelingsInferred:false,confirmedRestInferred:false};
 if(!s||availability===null){host.textContent='Aperçu indisponible : relire le contexte et les disponibilités.';return unavailable}
 try{
 const p=fromVerifiedPlanning(s,availability,Date.now());
 const intro=document.createElement('p');intro.textContent=p.plannedSlots+' créneau(x) provisoire(s), au plus '+p.weeklyCap+' par semaine. Règle expérimentale fondée sur les journées cyclistes enregistrées, pas sur une mesure de récupération.';host.append(intro);
 for(const w of [0,1]){
 const head=document.createElement('h3');head.textContent=w?'Semaine prochaine':'Cette semaine';host.append(head);
 const list=document.createElement('ul');
 for(const d of p.rows.filter(r=>r.week===w&&r.editable)){
 const li=document.createElement('li'),date=new Date(d.date+'T12:00:00Z').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'short',timeZone:'Europe/Paris'});
 const labels={candidate:'Créneau envisagé — à réévaluer le jour même','available-not-selected':'Libre, non retenu',unavailable:'Indisponible',unknown:'Non renseigné','already-recorded':'Activité déjà enregistrée'};
 li.textContent=date+' : '+labels[d.slot];if(d.slot==='candidate')li.style.fontWeight='bold';list.append(li)
 }host.append(list)
 }
 const end=document.createElement('p');end.textContent='Aucun entraînement activé. Type et durée à déterminer le jour même selon le contexte réel. Aucun rattrapage automatique.';host.append(end);return publicPlanning(p);
 }catch{host.textContent='Aperçu non calculé : données insuffisantes ou divergentes. Aucun entraînement activé.';return unavailable}
}
function renderAvailability(){
 const host=$('availabilityDays');host.replaceChildren();
 if(availability===null){availabilityDate=null;$('availabilityStatus').textContent='Disponibilités non lisibles ou contexte à relire.';return}
 const v=availabilityView(availability,Date.now());availabilityDate=v.asOf;
 for(let week=0;week<2;week++){
  const heading=document.createElement('h3');heading.textContent=week?'Semaine prochaine':'Cette semaine';host.append(heading);
  for(const d of v.days.filter(d=>d.week===week)){
   const lab=document.createElement('label'),i=document.createElement('input');lab.className='day';i.type='checkbox';i.value=d.date;i.checked=d.status==='available';i.disabled=!d.editable;i.dataset.editable=String(d.editable);
   const name=new Date(d.date+'T12:00:00Z').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'short',timeZone:'Europe/Paris'});
   lab.append(i,document.createTextNode(' '+name+(d.today?' (aujourd’hui)':'')+(d.editable?d.status==='unknown'?' — non renseigné':d.status==='available'?' — disponible enregistré':' — indisponible enregistré':' — passé')));host.append(lab)
  }
 }
 $('availabilityStatus').textContent='Coche tes jours disponibles, puis enregistre. Les jours non cochés seront déclarés indisponibles pour ces deux semaines, jamais comme jours de repos.';
}
$('saveAvailability').onclick=()=>{
 if(!state||!safe()||running||availability===null||availabilityDate!==localDay(Date.now()))return;
 const old=availability,selected=[...$('availabilityDays').querySelectorAll('input[data-editable="true"]:checked')].map(e=>e.value),cmd={asOf:availabilityDate,expectedRevision:old.revision,explicit:true,selected};
 task(async()=>{try{availability=await saveSelection(old,cmd,{active:safe});if(!safe())throw Error('Relire');renderAvailability();$('coachResult').textContent='';$('currentFeel').checked=false;const {durationScenarioEvaluated,durationScenarioAvailable,scenarioPhaseTotalsValid,availabilityScenarioBlocked,...base}=report??{};report={...base,...overview(availability,Date.now()),...showPlanning(state)};$('availabilityStatus').textContent='Disponibilités enregistrées et relues. Aucun entraînement activé.'}catch{availability=await inspectAvailability({active:safe});renderAvailability();$('availabilityStatus').textContent='Enregistrement non confirmé. Registre relu si possible.';if(report)report={...report,...overview(availability,Date.now()),...showPlanning(state)}}})
};
function showDuration(s){
 trace.mark('duration-render');try{
  const d=fromVerifiedGroup(s,Date.now()),fmt=x=>x===null?'indisponible':x.toFixed(1)+' min',names={road:'Route',indoor:'Home-trainer',virtual:'Virtuel'};
  $('durationReference').textContent=['Durées chronométrées déclarées dans les FIT — description des séances enregistrées, pas une durée prescrite ni une preuve de tolérance.',...d.windows.flatMap(w=>[w.days+' jours : '+w.confirmedDays+' journées confirmées.',...Object.entries(w.byKind).map(([k,v])=>names[k]+' : '+v.sessions+' séance(s), '+v.distinctDates+' date(s), médiane '+fmt(v.medianDeclaredMinutes)+', min '+fmt(v.minDeclaredMinutes)+', max '+fmt(v.maxDeclaredMinutes))]),'Les journées non confirmées restent incomplètes ; les durées exactes ne sont pas exportées.'].join('\n');
  trace.done('duration-render');return publicDuration(d);
 }catch{$('durationReference').textContent='Référence de durée indisponible ; historique et coach inchangés.';return {durationReferenceRead:false,durationWindows:0,recordedDurationReferenceAvailable:false,declaredTimerOnly:true,durationToleranceEstablished:false,individualDurationPrescribed:false,privateDurationValuesExported:false}}
}
function render(s,prefill=false){
 $('currentFeel').checked=false;$('coachResult').textContent='';trace.mark('calendar-render');renderCalendar(s);trace.done('calendar-render');trace.mark('memory-render');renderMemory(s);trace.done('memory-render');
 trace.mark('science-render');const science=inspectScience(s,Date.now());trace.done('science-render');trace.mark('journal-render');const display=displayJournal(s)+'\n\n'+science.display+'\n\nMémoire des observations : '+s.memory.records.length+' résultat(s) déclaré(s). Aucun apprentissage causal.';trace.done('journal-render');state=s;report={...s.report,...science.report,schema:'R11R-central-review-v1',batchVerified:true,storedDataRead:true,privateValuesExported:false,...bibliography,...showDuration(s),...overview(availability,Date.now()),...showPlanning(s)};renderAvailability();
 trace.mark('final-render');$('bibliography').textContent=bibliography?describeOverview(bibliography):'Bibliothèque non lue.';
 if(prefill){resetFeel();const p=existingObservation(s);if(p){for(const k of keys)$(k).value=p.feel[k];$('journalStatus').textContent='Observation du jour retrouvée à '+new Date(p.observedAt).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Paris'})+'. À vérifier avant de l’utiliser comme ressenti actuel. Aucune écriture.'}else $('journalStatus').textContent='Aucune observation du jour à récupérer. Saisie facultative.'}
 $('result').textContent='Historique vérifié : '+report.activities+' activités. '+report.confirmedDays+' journées confirmées.\n'+display;
 trace.done('final-render');trace.mark('complete');buttons();
}
function renderCalendar(s){
 $('calendarDays').replaceChildren();
 for(const d of s.calendar.inv.rows.slice(0,42)){const l=document.createElement('label'),i=document.createElement('input');l.className='day';i.type='checkbox';i.value=d.date;i.checked=s.valid.includes(d.date);l.append(i,document.createTextNode(' '+d.date+' — '+(d.overlaps?d.overlaps+' activité(s) connue(s)':'aucun vélo enregistré')+(s.stale.includes(d.date)?' — à reconfirmer':'')));$('calendarDays').append(l)}
}
$('allDays').onclick=()=>{if(!state||!safe()||running)return;for(const i of $('calendarDays').querySelectorAll('input'))i.checked=true};
$('confirmDays').onclick=()=>{if(!state||!safe()||running)return;const old=state,dates=[...$('calendarDays').querySelectorAll('input:checked')].map(e=>e.value);if(!window.confirm('Confirmer que toutes les séances cyclistes des journées cochées figurent dans l’historique ? Les autres journées restent non confirmées.'))return;task(async()=>{state=null;report=null;const s=await confirmGroup(old,dates,{active:safe,explicit:true,progress:(i,n)=>{$('phase').textContent='FIT vérifiés : '+i+'/'+n}});if(!safe())throw Error('Relire le calendrier');render(await inspectMemory(s,{active:safe}),true);$('phase').textContent='Calendrier enregistré et relu.'})};
for(const k of keys)$(k).onchange=()=>{$('currentFeel').checked=false;$('coachResult').textContent=''};
for(const k of ['goal','environment','weather','currentFeel','terrain'])$(k).onchange=()=>{$('coachResult').textContent=''};
const outcomes={improved:'Amélioration observée',unchanged:'Sans amélioration',worse:'Dégradation observée',inconclusive:'Non concluant'};
const actionLabels={'cadence-observe':'Comparer cadence et confort','cadence-conditions':'Vérifier conditions de cadence','endurance-observe':'Comparer maintien de l’effort facile','endurance-conditions':'Examiner terrain, durée et conditions','recovery-observe':'Réexaminer ressenti et charge','rest-observe':'Réexaminer les conditions de reprise'};
const statuses={'not-yet-observed':'Pas encore observée','insufficient-comparability':'Comparabilité insuffisante','previously-observed':'Résultat favorable observé','review-no-benefit':'Absence de bénéfice à réexaminer','review-adverse':'Résultat défavorable à réexaminer'};
function renderMemory(s){clearBackup();
 const previous=$('trialSelect').value;
 $('trialSelect').replaceChildren(new Option('Choisir une observation à corriger ou supprimer',''));
 for(const r of [...s.memory.records].sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id)))$('trialSelect').append(new Option(r.date+' — '+actionLabels[r.action]+' — '+r.context.environment+' / '+r.context.terrain+' — '+outcomes[r.outcome],r.id));
 if(s.memory.records.some(x=>x.id===previous))$('trialSelect').value=previous;
 $('trialDate').max=new Date(Date.parse(s.date+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 $('memoryStatus').textContent=s.memory.records.length+' observation(s) déclarée(s), stockées localement. Pas de preuve causale.';
}
$('trialSelect').onchange=()=>{const r=state?.memory.records.find(x=>x.id===$('trialSelect').value);if(r){$('trialOutcome').value=r.outcome;$('trialQuality').value=r.quality;}buttons()};
function memoryEdit(action){
 if(!state||!safe()||running)return;const old=state,revision=old.memory.revision;
 let cmd={action,expectedRevision:revision,explicit:true};
 if(action==='add'){
  if(!$('trialDate').value||$('trialDate').value>=old.date){$('memoryStatus').textContent='Choisir une date passée.';return}
  cmd.record={id:crypto.randomUUID(),date:$('trialDate').value,action:$('trialAction').value,context:{environment:$('trialEnvironment').value,goal:$('trialGoal').value,terrain:$('trialTerrain').value},outcome:$('trialOutcome').value,quality:$('trialQuality').value};
 }else{cmd.id=$('trialSelect').value;if(!cmd.id)return;if(action==='correct'){cmd.outcome=$('trialOutcome').value;cmd.quality=$('trialQuality').value;}}
 const message=action==='add'?'Enregistrer cette observation déclarée, sans preuve de causalité ?':action==='correct'?'Corriger uniquement le résultat et sa comparabilité ?':'Supprimer définitivement cette observation du registre local ? Les anciennes sauvegardes ne sont pas modifiées.';
 if(!window.confirm(message))return;
 task(async()=>{state=null;report=null;const s=await writeMemory(old,cmd,{active:safe});if(!safe())throw Error('Relire la mémoire');render(s);$('memoryStatus').textContent='Mémoire locale enregistrée et relue.';$('phase').textContent='Observation traitée.'});
}
$('trialAdd').onclick=()=>memoryEdit('add');$('trialCorrect').onclick=()=>memoryEdit('correct');$('trialRemove').onclick=()=>memoryEdit('remove');
$('trialBackup').onclick=()=>{if(!state||!safe()||running)return;const old=state;if(!window.confirm('Exporter une sauvegarde privée non chiffrée des observations ? À conserver hors GitHub.'))return;task(async()=>{const fresh=await inspectMemory(old,{active:safe}),text=await encodeBackup(fresh.memory,Date.now());if(!safe())throw Error('Export interrompu');const u=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='sauvegarde-privee-observations-R10X.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);render(fresh);$('memoryStatus').textContent='Sauvegarde privée préparée.'})};
$('trialBackupFile').onchange=()=>{clearBackup();$('memoryStatus').textContent='Fichier choisi, à vérifier avant restauration.';};
$('trialCheckBackup').onclick=()=>{if(!state||!safe()||running)return;const file=$('trialBackupFile').files[0],old=state;clearBackup();if(!file||file.size>16000000){$('memoryStatus').textContent='Sélectionner un fichier de sauvegarde valide.';return}
 task(async()=>{try{const text=await file.text();if(!safe())throw Error('Lecture interrompue');const fresh=await inspectMemory(old,{active:safe}),ticket=await inspectMemoryBackup(fresh,text,{active:safe});if(!safe()||$('trialBackupFile').files[0]!==file)throw Error('Fichier changé');render(fresh);if(ticket.status!=='refused')backupTicket={ticket,text,file};$('memoryStatus').textContent=ticket.status==='eligible'?'Sauvegarde vérifiée : '+ticket.records+' observation(s). Base vierge, restauration possible.':ticket.status==='identical'?'Sauvegarde identique : aucune modification nécessaire.':'Sauvegarde valide mais différente : mémoire existante protégée.';}catch(e){clearBackup();$('memoryStatus').textContent='Restauration non préparée : '+String(e.message).slice(0,120);}});};
$('trialRestore').onclick=()=>{if(!state||!safe()||running||!backupTicket)return;const old=state,b=backupTicket;if($('trialBackupFile').files[0]!==b.file){clearBackup();return}if(!window.confirm('Restaurer cette sauvegarde vérifiée ? Une mémoire différente ne sera jamais écrasée.'))return;clearBackup();task(async()=>{state=null;report=null;const fresh=await restoreMemory(old,b.text,b.ticket,{active:safe,explicit:true});if(!safe())throw Error('Relire la mémoire');render(fresh);$('memoryStatus').textContent='Sauvegarde restaurée ou identique, registre relu.';$('phase').textContent='Restauration vérifiée.';});};
$('coachPreview').onclick=()=>{if(!state||!safe()||running)return;
 const old=state,input={goal:$('goal').value,environment:$('environment').value,weather:$('weather').value,confirmedNow:$('currentFeel').checked,feel:values()},terrain=$('terrain').value;
 task(async()=>{const fresh=await inspectMemory(old,{active:safe});if(!safe())throw Error('Contexte à relire');const r=memoryPreview(fresh,input,terrain,Date.now()),p=r.preview,evidence=explainPreview(p),doc=attachDocumentaryContext(p);availability=await inspectAvailability({active:safe});if(!safe())throw Error('Lecture interrompue');renderAvailability();const dose=gateScenario(availability,p.candidate,Date.now(),()=>scenarioView(fresh,input,Date.now()));
 const labels={stop:'Ne pas s’entraîner',rest:'Repos à examiner',unavailable:'Conditions non vérifiées',review:'Réévaluation nécessaire',recovery:'Roulage très facile à examiner',cadence:'Cadence facile à examiner',endurance:'Endurance facile à examiner'};
 const lines=r.memory?.options.map(x=>x.label+' — '+statuses[x.state]+' ; '+x.comparableRecords+' observation(s) comparable(s)')??[];
 state=fresh;report={...report,solutionRecords:fresh.report.solutionRecords,solutionRevision:fresh.report.solutionRevision,solutionsReadVerified:true,privateValuesExported:false,solutionValuesExported:false,...overview(availability,Date.now()),...showPlanning(fresh),...dose.report};
 $('coachResult').textContent=[labels[p.candidate],p.reason,evidence.objective,evidence.limit,evidence.measure,'Aucune prescription ni score physiologique.',...dose.lines,'Références : '+evidence.references.map(x=>x.title+' ('+x.year+') — '+x.url).join('\n'),'Pistes issues de la mémoire, pas un classement d’efficacité :',...(lines.length?lines:['Aucune piste compatible à ce stade.']),'Règles expérimentales.','Notes documentaires — pas une revue systématique :',...doc.documentaryNotes.map(x=>x.authors+' ('+x.year+') — '+x.finding+' Limites : '+x.limit+' '+x.url),'Les références découvertes en ligne ne modifient pas cette décision.'].join('\n');
 });};

function launch(){
 if(running||!ready()||navigator.onLine||document.hidden)return;
 attempted=true;simulation=null;state=null;report=null;resetFeel();$('result').textContent='';$('journalStatus').textContent='';
 task(async()=>{const r=await validateBatch({run:async()=>{trace.mark('tests');const x=await runTests();trace.done('tests');simulation=x;$('status').textContent=x.passed+'/'+x.total+' contrôles réussis.';return x},read:async()=>{trace.mark('group-read');const group=await inspectGroup(Date.now(),{active:safe,progress:(i,n)=>{trace.progress(i,n);$('phase').textContent='FIT vérifiés : '+i+'/'+n}});trace.done('group-read');trace.mark('memory-read');const s=await inspectMemory(group,{active:safe});trace.done('memory-read');trace.mark('batch-verify');return s},active:safe,expected:977,onStage:s=>{$('phase').textContent=s==='tests'?'Contrôles automatiques en cours…':'Lecture des données locales…'}});
 if(r.state){trace.done('batch-verify');trace.mark('bibliography-read');bibliography=await inspectBibliography({active:safe});trace.done('bibliography-read');availability=await inspectAvailability({active:safe});if(!safe())throw Error('Lecture interrompue');render(r.state,true);$('phase').textContent='Validation groupée terminée. Exporter le diagnostic global.'}else{$('phase').textContent='Échec de contrôle : lecture bloquée. Exporter le diagnostic.';refusal='tests-failed'}},true);
}
function auto(){buttons();if(mayStart({ready:ready(),online:navigator.onLine,hidden:document.hidden,running,attempted}))launch()}
$('run').onclick=launch;$('cancel').onclick=()=>{invalid=true;state=null;report=null;buttons()};$('reload').onclick=()=>location.reload();
$('feel').onclick=()=>{if(state&&safe())try{$('result').textContent=displayJournal(state,values())}catch{$('phase').textContent='Relire le contexte.'}};
$('loadToday').onclick=()=>{$('currentFeel').checked=false;$('coachResult').textContent='';if(state&&safe()){const p=existingObservation(state);if(p){for(const k of keys)$(k).value=p.feel[k];$('journalStatus').textContent='Observation relue, à vérifier.'}}};
function edit(action){if(!state||!safe()||running)return;const old=state,f=values();if(!window.confirm(action==='remove'?'Supprimer uniquement l’observation du jour ?':'Enregistrer ces réponses privées sur cet appareil ?'))return;task(async()=>{state=null;report=null;const s=await saveToday(old,f,action,{active:safe,explicit:true});if(!safe())throw Error('Relire le journal');if(action==='remove')resetFeel();render(await inspectMemory(s,{active:safe}));$('journalStatus').textContent=action==='remove'?'Observation supprimée.':'Observation enregistrée et relue.'})}
$('save').onclick=()=>edit('save');$('remove').onclick=()=>edit('remove');
$('export').onclick=()=>{if(running||!lastDiagnostic||document.hidden)return;const data=exportDiagnostic(lastDiagnostic,navigator.onLine);const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-central-R11R.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)};
window.addEventListener('online',invalidate);window.addEventListener('offline',auto);document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)invalidate();else auto()});
async function setup(){try{const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});const c=navigator.serviceWorker.controller;if(!c||c.scriptURL!==new URL('./sw.js',location.href).href)throw Error('Recharger en ligne pour activer le cache');cache=await new Promise((ok,no)=>{const ch=new MessageChannel(),t=setTimeout(()=>{ch.port1.close();no(Error('Audit sans réponse'))},30000);ch.port1.onmessage=e=>{clearTimeout(t);ch.port1.close();ok(e.data)};c.postMessage('audit-central',[ch.port2])});$('cache').textContent=cache.passed+'/228 ressources vérifiées. '+(ready()?'Banc prêt.':'Version ou cache incomplet.');$('phase').textContent=ready()?'Couper Internet pour démarrer automatiquement.':'Recharger en ligne.';if(reg.waiting)$('phase').textContent='Mise à jour disponible : fermer les onglets du banc puis rouvrir en ligne.'}catch(e){$('cache').textContent=e.message}auto()}
navigator.serviceWorker?.addEventListener('controllerchange',()=>{cache=null;invalidate();$('cache').textContent='Recharger en ligne.'});$('references').textContent=referencesText()+'\n\nCatalogue documentaire :\n'+documentaryCatalog().sheets.map(s=>s.title+' — '+(s.status==='research-required'?'Recherche spécifique requise : '+s.missing:s.objective+' '+s.measure)).join('\n');buttons();setup();
