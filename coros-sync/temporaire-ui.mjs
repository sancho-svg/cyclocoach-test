import {home} from './prepare.mjs';
import {eligible} from './controle.mjs';
import {startTemporary,slot} from './temporaire.mjs';
const $=id=>document.getElementById(id);
const go=$('go');
function stop(reason){
 $('heading').textContent='Essai interrompu';
 $('guide').textContent='Ne crée pas de nouvel identifiant. Transmets le résultat ci-dessous.';
 $('terms').hidden=true;$('after').textContent='Ne transmets aucune adresse de connexion.';
 const line='R21F · EU · '+reason;
 $('code').textContent=line;go.disabled=false;go.textContent='Copier le résultat';
 go.onclick=async()=>{
  try{await navigator.clipboard.writeText(line);go.disabled=true;go.textContent='Résultat copié'}
  catch{$('after').textContent='Appui long sur la ligne verte pour la copier.'}
 };
}
function start(){
 if(location.origin+location.pathname!==home+'temporaire.html'||!isSecureContext||window.top!==window.self)return stop('ADRESSE');
 if(location.search||location.hash)history.replaceState(null,'',location.pathname);
 if(!eligible(localStorage))return stop('CONTEXTE');
 if(sessionStorage.getItem(slot)!==null){sessionStorage.removeItem(slot);return stop('RETOUR-MANUEL')}
 go.textContent='Autoriser le test temporaire';go.disabled=false;
 go.onclick=async()=>{
  go.disabled=true;go.textContent='Ouverture de COROS…';
  try{
   const r=await startTemporary(localStorage,sessionStorage,true);
   if(r.status)return stop(r.status);
   location.assign(r.url);
  }catch{stop('NAVIGATEUR')}
 };
}
window.addEventListener('pageshow',e=>{
 if(e.persisted){try{sessionStorage.removeItem(slot)}catch{}stop('RETOUR-MANUEL')}
});
try{start()}catch{stop('STOCKAGE')}
