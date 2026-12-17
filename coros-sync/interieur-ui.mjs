import {home} from './prepare.mjs';
import {eligible} from './controle.mjs';
import {startTemporary,rideSlot as slot,slot as first,localSlot} from './temporaire.mjs?v=21h';
import {dayOK,paris} from './sortie.mjs?v=21h';
import {protect} from './protection.mjs';
const $=id=>document.getElementById(id);
const go=$('go');
function stop(reason){
 $('day').disabled=true;$('heading').textContent='Essai interrompu';
 $('guide').textContent='Ne crée pas de nouvel identifiant. Transmets le résultat ci-dessous.';
 $('terms').hidden=true;$('after').textContent='Ne transmets aucune adresse de connexion.';
 const line='R21H · EU · '+reason;
 $('code').textContent=line;go.disabled=false;go.textContent='Copier le résultat';
 go.onclick=async()=>{
  try{await navigator.clipboard.writeText(line);go.disabled=true;go.textContent='Résultat copié'}
  catch{$('after').textContent='Appui long sur la ligne verte pour la copier.'}
 };
}
function start(){
 if(location.origin+location.pathname!==home+'interieur.html'||!isSecureContext||window.top!==window.self)return stop('ADRESSE');
 const reference=location.hash.slice(1)||'none';
 if(location.search||location.hash)history.replaceState(null,'',location.pathname);
 if(reference!=='none'&&!/^[a-f0-9]{64}$/.test(reference))return stop('REFERENCE');
 $('heading').textContent=reference==='none'?'Essai sans référence externe':'Comparaison avec ton archive';
 if(!eligible(localStorage))return stop('CONTEXTE');
 if([slot,first,localSlot].some(k=>sessionStorage.getItem(k)!==null)){
  for(const k of [slot,first,localSlot])sessionStorage.removeItem(k);
  return stop('RETOUR-MANUEL');
 }
 const input=$('day');input.max=paris(Date.now());input.value='';input.disabled=false;
 go.textContent='Choisis la date ci-dessus';go.disabled=true;
 input.oninput=()=>{go.disabled=!dayOK(input.value);go.textContent=go.disabled?'Choisis la date ci-dessus':'Lire la séance en intérieur';$('after').textContent=go.disabled?'Choisis une date valide, aujourd’hui ou avant.':'Garde Internet et cet onglet ouverts jusqu’à la consigne.'};
 go.onclick=async()=>{
  const day=input.value;if(!dayOK(day))return stop('DATE');
  input.disabled=true;go.disabled=true;go.textContent='Préparation du retour…';
  try{
   if(!await protect().catch(()=>false))return stop('PROTECTION');
   go.textContent='Ouverture de COROS…';
   const r=await startTemporary(localStorage,sessionStorage,'READ-INDOOR-TEST',fetch,Date.now(),true,day,reference);
   if(r.status)return stop(r.status);
   location.assign(r.url);
  }catch{stop('NAVIGATEUR')}
 };
}
window.addEventListener('pageshow',e=>{
 if(e.persisted){try{sessionStorage.removeItem(slot)}catch{}stop('RETOUR-MANUEL')}
});
try{start()}catch{stop('STOCKAGE')}
