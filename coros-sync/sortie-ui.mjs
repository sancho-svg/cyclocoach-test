import {home} from './prepare.mjs';
import {eligible} from './controle.mjs';
import {startTemporary,rideSlot as slot,slot as first,localSlot} from './temporaire.mjs?v=21g';
import {dayOK,paris} from './sortie.mjs';
import {protect} from './protection.mjs';
const $=id=>document.getElementById(id);
const go=$('go');
function stop(reason){
 $('day').disabled=true;$('heading').textContent='Essai interrompu';
 $('guide').textContent='Ne crée pas de nouvel identifiant. Transmets le résultat ci-dessous.';
 $('terms').hidden=true;$('after').textContent='Ne transmets aucune adresse de connexion.';
 const line='R21G · EU · '+reason;
 $('code').textContent=line;go.disabled=false;go.textContent='Copier le résultat';
 go.onclick=async()=>{
  try{await navigator.clipboard.writeText(line);go.disabled=true;go.textContent='Résultat copié'}
  catch{$('after').textContent='Appui long sur la ligne verte pour la copier.'}
 };
}
function start(){
 if(location.origin+location.pathname!==home+'sortie.html'||!isSecureContext||window.top!==window.self)return stop('ADRESSE');
 if(location.search||location.hash)history.replaceState(null,'',location.pathname);
 if(!eligible(localStorage))return stop('CONTEXTE');
 if([slot,first,localSlot].some(k=>sessionStorage.getItem(k)!==null)){
  for(const k of [slot,first,localSlot])sessionStorage.removeItem(k);
  return stop('RETOUR-MANUEL');
 }
 const input=$('day');input.max=paris(Date.now());input.value=input.max;input.disabled=false;
 go.textContent='Lire la sortie et son FIT';go.disabled=false;
 input.oninput=()=>{go.disabled=!dayOK(input.value);$('after').textContent=go.disabled?'Choisis une date valide, aujourd’hui ou avant.':'Reste dans cet onglet jusqu’au résultat.'};
 go.onclick=async()=>{
  const day=input.value;if(!dayOK(day))return stop('DATE');
  input.disabled=true;go.disabled=true;go.textContent='Préparation du retour…';
  try{
   if(!await protect().catch(()=>false))return stop('PROTECTION');
   go.textContent='Ouverture de COROS…';
   const r=await startTemporary(localStorage,sessionStorage,'READ-ONE-FIT',fetch,Date.now(),true,day);
   if(r.status)return stop(r.status);
   location.assign(r.url);
  }catch{stop('NAVIGATEUR')}
 };
}
window.addEventListener('pageshow',e=>{
 if(e.persisted){try{sessionStorage.removeItem(slot)}catch{}stop('RETOUR-MANUEL')}
});
try{start()}catch{stop('STOCKAGE')}
