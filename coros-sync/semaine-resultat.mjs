import {preview} from './semaine.mjs';
function compare(batch){
 return new Promise(resolve=>{
  let worker,timer;
  const done=value=>{clearTimeout(timer);worker?.terminate();resolve(value??{code:'INDEX-A-VERIFIER',summary:preview(batch,null)})};
  try{
   worker=new Worker(new URL('./semaine-local.mjs',import.meta.url),{type:'module'});
   timer=setTimeout(()=>done(),35000);
   worker.onmessage=e=>done(e.data);worker.onerror=()=>done();
   worker.postMessage(batch);
  }catch{done()}
 });
}
export async function show(batch,el,label){
 const {code,summary:s}=await compare(batch);
 const info=el('sport');
 el('heading').textContent=s.index?'Comparaison terminée':'Liste COROS reçue';
 const hint=s.index?'Estimation par horaire et type de vélo. Seul un contrôle du FIT peut confirmer un doublon.':
  code==='INDEX-ABSENT'?'Aucune archive R8 ou R9 repérée dans ce profil Chrome.':'Historique local non vérifié ou incomplet.';
 el('guide').textContent=hint+(s.index?'':' Impossible de conclure sur les sorties manquantes.')+' Aucun import. '+label;
 const lines=['Sur route · '+s.road,'En intérieur · '+s.indoor];
 if(s.pending)lines.push('En attente · '+s.pending);
 if(s.index)lines.push('Probablement déjà présentes · '+s.probablyPresent,'Sans correspondance locale · '+s.unmatched,'À vérifier · '+s.toCheck);
 if(batch.completed.length){
  const date=new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  lines.push('');
  for(const x of batch.completed.slice(-20).reverse())lines.push(date.format(x.start)+' · '+(x.sport===200?'Route':'Intérieur'));
  if(batch.completed.length>20)lines.push('Affichage limité aux 20 plus récentes.');
 }
 info.style.whiteSpace='pre-line';info.textContent=lines.join('\n');info.hidden=false;
 window.addEventListener('pagehide',()=>{info.textContent='';info.hidden=true},{once:true});
 return code;
}
