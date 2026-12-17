// Fixed status strings only. Strip the URL before loading the callback handlers.
async function processReturn(){
 const query=location.search,fragment=location.hash;
 history.replaceState(null,'',location.pathname);
 if(window.top!==window.self||!isSecureContext||location.origin+location.pathname!=='https://sancho-svg.github.io/cyclocoach-test/coros-sync/retour.html')return {status:'ADRESSE'};
 const {slot,localSlot,rideSlot,finishTemporary}=await import('./temporaire.mjs?v=21g');
 if(sessionStorage.getItem(rideSlot)!==null){
  if(sessionStorage.getItem(slot)!==null||sessionStorage.getItem(localSlot)!==null){
   for(const k of [slot,localSlot,rideSlot])sessionStorage.removeItem(k);
   return {ride:true,status:'SESSIONS',cleanup:'SANS-ECHANGE'};
  }
  const mode=document.documentElement.dataset.local==='r21f2'?'local':'direct';
  return {...await finishTemporary(localStorage,sessionStorage,query,fragment,fetch,Date.now(),mode,true),ride:true,channel:query&&fragment?'MIXTE':query?'Q':fragment?'F':'VIDE'};
 }
 if(sessionStorage.getItem(localSlot)!==null){
  const mode=document.documentElement.dataset.local==='r21f2'?'local':'direct';
  const channel=query&&fragment?'MIXTE':query?'Q':fragment?'F':'VIDE';
  const report=await finishTemporary(localStorage,sessionStorage,query,fragment,fetch,Date.now(),mode);
  return {...report,v2:true,channel};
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
  info.textContent=d.distance.toFixed(2).replace('.',',')+' km · '+Math.floor(d.seconds/60)+' min '+d.seconds%60+' s · '+n(d.records)+' relevés'+(d.kcal!=null?' · '+n(d.kcal)+' kcal estimées · '+n(d.rate)+' kcal/h active':'');
  window.addEventListener('pagehide',()=>{info.textContent='';info.hidden=true},{once:true});
 }
}
const line=(r.ride?'R21G':r.legacy?'R21E':r.v2?'R21F2':'R21F')+' · EU · '+r.status+(r.cleanup?' · '+r.cleanup:'')+(r.channel?' · '+r.channel:'');
el('code').textContent=line;el('go').disabled=false;el('go').textContent='Copier le résultat';
el('after').textContent='Colle uniquement la ligne verte dans la conversation.';
el('go').onclick=async()=>{
 try{await navigator.clipboard.writeText(line);el('go').disabled=true;el('go').textContent='Résultat copié'}
 catch{el('after').textContent='Appui long sur la ligne verte pour la copier.'}
};
