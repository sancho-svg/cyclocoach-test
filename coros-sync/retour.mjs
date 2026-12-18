// Fixed status strings only. Strip the URL before loading the callback handlers.
async function processReturn(){
 const query=location.search,fragment=location.hash;
 history.replaceState(null,'',location.pathname);
 if(window.top!==window.self||!isSecureContext||location.origin+location.pathname!=='https://sancho-svg.github.io/cyclocoach-test/coros-sync/retour.html')return {status:'ADRESSE'};
 const {slot,localSlot,rideSlot,finishTemporary}=await import('./temporaire.mjs?v=21l');
 if(sessionStorage.getItem(rideSlot)!==null){
  if(sessionStorage.getItem(slot)!==null||sessionStorage.getItem(localSlot)!==null){
   for(const k of [slot,localSlot,rideSlot])sessionStorage.removeItem(k);
   return {ride:true,status:'SESSIONS',cleanup:'SANS-ECHANGE'};
  }
  let indoor=false;
  try{indoor=Object.hasOwn(JSON.parse(sessionStorage.getItem(rideSlot)),'reference')}catch{}
  const mode=document.documentElement.dataset.local==='r21f2'?'local':'direct';
  return {...await finishTemporary(localStorage,sessionStorage,query,fragment,fetch,Date.now(),mode,true),ride:true,indoor,channel:query&&fragment?'MIXTE':query?'Q':fragment?'F':'VIDE'};
 }
 if(sessionStorage.getItem(localSlot)!==null){
  const mode=document.documentElement.dataset.local==='r21f2'?'local':'direct';
  const channel=query&&fragment?'MIXTE':query?'Q':fragment?'F':'VIDE';
  let listing=false,missing=false;
  try{const c=JSON.parse(sessionStorage.getItem(localSlot));listing=Object.hasOwn(c,'range');missing=c.missing===true}catch{}
  const report=await finishTemporary(localStorage,sessionStorage,query,fragment,fetch,Date.now(),mode);
  return {...report,v2:true,channel,listing,missing};
 }
 if(sessionStorage.getItem(slot)!==null)return finishTemporary(localStorage,sessionStorage,query,fragment);
 const old=await import('./controle.mjs');
 return {legacy:true,status:await old.readReturn(sessionStorage,query,fragment)};
}
const r=await processReturn().catch(()=>({status:'INATTENDU',cleanup:'NON-CONFIRME'}));
const el=id=>document.getElementById(id);
const ok=r.status.startsWith('CATALOGUE-');
const label=r.cleanup==='REVOCATION-200'?'COROS a accepté la demande de révocation. L’accord sur le compte peut subsister.':
 r.cleanup==='NON-CONFIRME'?'Révocation non confirmée. Ne relance pas le test.':
 r.cleanup==='SANS-ECHANGE'?'Aucun échange de code effectué.':
 r.cleanup==='SANS-JETON'?'Aucun jeton utilisable reçu.':'Aucun accès demandé par cette page.';
el('heading').textContent=ok?'Catalogue reçu':r.status==='REFUS'?'Refus reçu':'Retour à vérifier';
el('guide').textContent=(ok?'Liste technique vérifiée. Aucune sortie consultée. ':'')+label;
if(r.ride){
 const d=r.display,info=el('sport');
 el('heading').textContent=d?'Sortie vérifiée':r.status==='REFUS'?'Accès refusé':'Essai arrêté';
 const reasons={AUCUNE:'Aucune sortie correspondante.',PLUSIEURS:'Plusieurs sorties possibles. Aucun FIT demandé.',
  'FIT-ECART-KCAL':'Les calories des deux sources diffèrent.', 'FIT-SANS-KCAL':'Calories indisponibles.',
  'FIT-VERIFIE':'Durée, distance et calories concordent.', 'FIT-ENERGIE-PARTIELLE':'Une seule source de calories disponible.',
  'FIT-DIVERGENCE':'Les données du FIT ne correspondent pas au résumé.'};
 el('guide').textContent=(reasons[r.status]||'Conserve le résultat sans relancer cet essai.')+' '+label;
 if(d){
  const n=v=>Math.round(v).toLocaleString('fr-FR');
  info.hidden=false;
  info.textContent=(d.distance===null?'Distance indisponible':d.distance.toFixed(2).replace('.',',')+' km')+' · '+Math.floor(d.seconds/60)+' min '+d.seconds%60+' s · '+n(d.records)+' relevés'+(d.kcal!=null?' · '+n(d.kcal)+' kcal estimées · '+n(d.rate)+' kcal/h active':'');
  window.addEventListener('pagehide',()=>{info.textContent='';info.hidden=true},{once:true});
 }
}
function finish(line){
 el('code').textContent=line;el('go').disabled=false;el('go').textContent='Copier le résultat';
 el('after').textContent='Colle uniquement la ligne verte dans la conversation.';
 el('go').onclick=async()=>{
  try{await navigator.clipboard.writeText(line);el('go').disabled=true;el('go').textContent='Résultat copié'}
  catch{el('after').textContent='Appui long sur la ligne verte pour la copier.'}
 };
}
const line=(r.missing?'R21L':r.listing?'R21K':r.indoor?'R21H':r.ride?'R21G':r.legacy?'R21E':r.v2?'R21F2':'R21F')+' · EU · '+r.status+(r.cleanup?' · '+r.cleanup:'')+(r.channel?' · '+r.channel:'');
if(r.missing){
 if(!r.candidate){
  const messages={'RIEN-A-AJOUTER':'Aucune sortie sans correspondance à proposer sur ces sept jours.',
   'A-REVOIR':'Séances en attente ou correspondances incertaines. Aucun FIT demandé.',
   'INDEX':'La collection locale n’a pas pu être confirmée. Aucun FIT demandé.',
   'FIT-DIVERGENCE':'Le FIT et le résumé divergent. Aucun ajout.'};
  el('heading').textContent='Aucun ajout';
  el('guide').textContent=(messages[r.status]||'Aucune écriture locale. Ne relance pas le test.')+' '+label;
  finish(line);
 }else{
  el('heading').textContent='Vérification du FIT';
  el('guide').textContent=label+' Aucun ajout avant ton accord sur cet écran.';
  try{const {present}=await import('./ajout-resultat.mjs');present(r,el,finish,line)}
  catch{r.candidate=null;finish(line+' · MODULE-INDISPONIBLE')}
 }
}
else if(r.listing){
 if(r.batch){
  el('heading').textContent='Comparaison locale';
  el('guide').textContent='Liste reçue. Vérification des archives de Chrome en lecture seule. Garde cet onglet ouvert.';
  try{
   const {show}=await import('./semaine-resultat.mjs');
   const code=await show(r.batch,el,label);
   finish(line+' · '+code);
  }catch{el('guide').textContent=label;finish(line+' · INDEX-A-VERIFIER')}
  finally{r.batch=null}
 }else{
  el('heading').textContent='Comparaison interrompue';
  el('guide').textContent=label+' Aucun import. Copie le résultat sans relancer la connexion.';
  finish(line);
 }
}
else if(!r.indoor||!r.candidate)finish(line);
else{
 try{
  const {offlineCheck}=await import('./relecture.mjs');
  const btn=el('go'),d=r.candidate;
  const more=[d.load!=null?'Charge COROS '+d.load:null,d.aerobic!=null?'Effet aérobie '+d.aerobic.toLocaleString('fr-FR'):null,
   d.anaerobic!=null?'Effet anaérobie '+d.anaerobic.toLocaleString('fr-FR'):null].filter(Boolean);
  if(more.length)el('sport').textContent+=' · '+more.join(' · ');
  el('heading').textContent='Coupe Internet maintenant';
  el('guide').textContent=(r.status==='FIT-SANS-DISTANCE'?'Durées et calories concordantes. Distance non vérifiable. ':'Le FIT et le résumé concordent. ')+label+' Désactive le Wi-Fi et les données mobiles sans fermer cet onglet.';
  el('after').textContent='Lance le contrôle quand tu as coupé Internet. Il crée puis supprime une copie chiffrée de test dans Chrome. Ton historique reste intact.';
  btn.textContent='Vérifier hors connexion';btn.disabled=false;
  let left=false;
  window.addEventListener('pagehide',()=>{left=true;d.buf=null;r.candidate=null;btn.disabled=true;btn.onclick=null},{once:true});
  window.addEventListener('pageshow',e=>{if(e.persisted&&left)finish(line+' · INTERROMPU')});
  btn.onclick=async()=>{
   if(navigator.onLine){
    el('after').textContent='Chrome détecte encore Internet. Vérifie le Wi-Fi et les données mobiles, puis réessaie. Si cela persiste, indique « réseau détecté » sans relancer COROS.';return;
   }
   btn.disabled=true;btn.textContent='Relecture en cours…';
   el('heading').textContent='Vérification locale';
   el('guide').textContent='Garde cet onglet ouvert. Aucune nouvelle demande à COROS.';
   el('after').textContent='Patiente quelques secondes.';
   let changed=false;
   const mark=()=>{changed=true};window.addEventListener('online',mark);
   let outcome;
   try{outcome=await offlineCheck(d,r.reference)}catch{outcome='LOCAL-ECHEC'}
   finally{window.removeEventListener('online',mark);d.buf=null;r.candidate=null}
   if(left)return;
   const offline=!changed&&!navigator.onLine,ok=outcome.startsWith('UNIQUE');
   el('heading').textContent=ok?'Une seule séance comptée':'Contrôle à vérifier';
   const comparison=outcome.endsWith('ARCHIVE-OK')?'Les relevés contrôlés concordent avec ton archive.':
    outcome.endsWith('ECART')?'Écart avec la référence. Aucune fusion.':'Comparaison avec l’archive non confirmée.';
   el('guide').textContent=(ok?'Le deuxième import local a été refusé. Copie de test supprimée. '+comparison:
    outcome==='NETTOYAGE-A-VERIFIER'?'Suppression de la copie chiffrée non confirmée.':'Relecture non confirmée. Ne relance pas le test.')+
    (offline?'':' Connexion détectée pendant le contrôle.')+' Tu peux réactiver Internet.';
   finish(line+' · '+(offline?'HORS-LIGNE':'RESEAU')+' · '+outcome);
  };
 }catch{r.candidate=null;finish(line+' · MODULE-INDISPONIBLE')}
}
