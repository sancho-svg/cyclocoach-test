import {home} from './prepare.mjs';
import {eligible} from './controle.mjs';
import {startTemporary,rideSlot as slot,slot as first,localSlot} from './temporaire.mjs?v=21k';
import {week} from './semaine.mjs';
import {protect} from './protection.mjs';
const $=id=>document.getElementById(id);
const go=$('go');
function stop(reason){
 $('heading').textContent='Essai interrompu';
 $('guide').textContent='Ne crée pas de nouvel identifiant. Transmets le résultat ci-dessous.';
 $('terms').hidden=true;$('after').textContent='Ne transmets aucune adresse de connexion.';
 const line='R21K · EU · '+reason;
 $('code').textContent=line;go.disabled=false;go.textContent='Copier le résultat';
 go.onclick=async()=>{
  try{await navigator.clipboard.writeText(line);go.disabled=true;go.textContent='Résultat copié'}
  catch{$('after').textContent='Appui long sur la ligne verte pour la copier.'}
 };
}
function start(){
 if(location.origin+location.pathname!==home+'semaine.html'||!isSecureContext||window.top!==window.self)return stop('ADRESSE');
 if(location.search||location.hash)history.replaceState(null,'',location.pathname);
 if(!eligible(localStorage))return stop('CONTEXTE');
 if([slot,first,localSlot].some(k=>sessionStorage.getItem(k)!==null)){
  for(const k of [slot,first,localSlot])sessionStorage.removeItem(k);
  return stop('RETOUR-MANUEL');
 }
 const span=week(Date.now()),fr=d=>d.split('-').reverse().join('/');
 $('period').textContent='Du '+fr(span.first)+' au '+fr(span.last)+' inclus · heure de Paris';
 go.textContent='Comparer mes sorties';go.disabled=false;
 go.onclick=async()=>{
  if(!navigator.onLine){$('after').textContent='Rétablis Internet avant de continuer.';return}
  go.disabled=true;go.textContent='Préparation du retour…';
  try{
   if(!await protect().catch(()=>false))return stop('PROTECTION');
   go.textContent='Ouverture de COROS…';
   const r=await startTemporary(localStorage,sessionStorage,'READ-WEEK-ONLY',fetch,Date.now(),true,null,null,span);
   if(r.status)return stop(r.status);
   location.assign(r.url);
  }catch{stop('NAVIGATEUR')}
 };
}
window.addEventListener('pageshow',e=>{
 if(e.persisted){try{sessionStorage.removeItem(localSlot)}catch{}stop('RETOUR-MANUEL')}
});
try{start()}catch{stop('STOCKAGE')}
