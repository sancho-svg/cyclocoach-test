export function present(r,el,finish,line){
 const worker=new Worker(new URL('./ajout-local.mjs',import.meta.url),{type:'module'});
 const info=el('sport'),button=el('go'),d=r.display,fit=r.candidate.fit;
 let timer,busy=false,closed=false;
 const end=code=>{
  if(closed)return;
  closed=true;clearTimeout(timer);worker.terminate();button.onclick=null;
  const states={
   'AJOUT-VERIFIE':['Sortie ajoutée','Le FIT et la sauvegarde locale ont été relus et vérifiés.'],
   'AJOUT-SAUVEGARDE-EN-ATTENTE':['Sortie ajoutée','Sauvegarde locale à vérifier. Ne réimporte pas ce FIT.'],
   'AJOUT-A-VERIFIER':['Ajout à vérifier','Écriture effectuée, relecture non confirmée. Ne réimporte pas ce FIT.'],
   'ECRITURE-A-VERIFIER':['Résultat à vérifier','L’écriture a pu commencer. Ne relance pas cet essai.'],
   'DEJA-PRESENT':['Déjà dans ton historique','Aucune nouvelle copie ajoutée.'],
   'MODIFICATION':['Historique modifié','L’aperçu est périmé. Aucun ajout.'],
   'EXPIRE':['Aperçu expiré','Aucune écriture demandée.']
  };
  const msg=states[code]||['Contrôle interrompu','Aucun nouvel ajout confirmé. Ne relance pas cet essai.'];
  el('heading').textContent=msg[0];el('guide').textContent=msg[1];
  finish(line+' · '+code);
 };
 const trouble=()=>end(busy?'ECRITURE-A-VERIFIER':'CONTROLE-REFUSE');
 const timeout=ms=>{clearTimeout(timer);timer=setTimeout(trouble,ms)};
 worker.onerror=trouble;worker.onmessageerror=trouble;
 window.addEventListener('pagehide',()=>{
  clearTimeout(timer);worker.terminate();info.textContent='';info.hidden=true;button.disabled=true;button.onclick=null;
 },{once:true});
 window.addEventListener('pageshow',e=>{if(e.persisted&&!closed)trouble()});
 worker.onmessage=({data})=>{
  if(data.progress){
   timeout(180000);el('after').textContent='Contrôle local des FIT · '+data.progress.join(' / ');return;
  }
  if(data.code!=='PRET')return end(data.code);
  clearTimeout(timer);timer=setTimeout(()=>end('EXPIRE'),600000);
  const date=new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris',dateStyle:'long',timeStyle:'short'}).format(fit.start);
  const distance=d.distance===null?'Distance indisponible':d.distance.toLocaleString('fr-FR',{maximumFractionDigits:2})+' km';
  const duration=Math.floor(d.seconds/60)+' min '+d.seconds%60+' s';
  el('heading').textContent='Vérifie cette séance';
  el('guide').textContent='Le FIT a été contrôlé. Il n’est pas encore enregistré dans ton historique.';
  info.hidden=false;info.style.whiteSpace='pre-line';
  info.textContent=[date,fit.kind==='road'?'Vélo de route':'Home trainer',distance+' · '+duration,Math.round(d.kcal)+' kcal estimées'].join('\n');
  el('after').textContent='Si tu reconnais cette séance, le bouton ajoute son FIT dans cet historique et lance une sauvegarde locale. Sinon, ferme cet onglet sans valider.';
  button.textContent='Ajouter et sauvegarder';button.disabled=false;
  button.onclick=e=>{
   if(!e.isTrusted||busy||closed||document.hidden)return;
   busy=true;button.disabled=true;button.textContent='Sauvegarde en cours…';
   el('heading').textContent='Ajout local';el('guide').textContent='Ne ferme pas cet onglet avant la fin de la vérification.';
   el('after').textContent='Lecture des archives et de la sauvegarde.';timeout(180000);
   worker.postMessage({type:'confirm',addOne:true});
  };
 };
 const bytes=r.candidate.buf;r.candidate=null;
 timeout(180000);
 worker.postMessage({type:'preview',bytes,expected:fit.raw},[bytes]);
}
