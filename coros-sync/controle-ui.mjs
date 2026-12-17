import {home} from './prepare.mjs';
import {begin,eligible,slot} from './controle.mjs';
const go=document.getElementById('go'),heading=document.getElementById('heading'),guide=document.getElementById('guide');
const after=document.getElementById('after'),code=document.getElementById('code');
function finish(status){
 heading.textContent='Essai interrompu';
 guide.textContent='Ne relance pas une inscription. Transmets uniquement le résultat ci-dessous.';
 code.textContent='R21E · EU · '+status;
 after.textContent='Ne partage aucune adresse de connexion.';
 go.disabled=false;go.textContent='Copier le résultat';
 go.onclick=async()=>{try{await navigator.clipboard.writeText(code.textContent);go.disabled=true;go.textContent='Résultat copié'}catch{after.textContent='Appui long sur la ligne verte pour la copier.'}};
}
function init(){
 if(window.top!==window.self||!isSecureContext||location.origin+location.pathname!==home+'controle.html')return finish('ADRESSE');
 if(location.search||location.hash)history.replaceState(null,'',location.pathname);
 if(!eligible(localStorage))return finish('CONTEXTE');
 if(sessionStorage.getItem(slot)!==null){sessionStorage.removeItem(slot);return finish('RETOUR-MANUEL')}
 go.textContent='Ouvrir COROS pour le test';go.disabled=false;
 go.onclick=async()=>{
  go.disabled=true;go.textContent='Vérification en cours…';
  try{
   const r=await begin(localStorage,sessionStorage,true);
   if(r.status)return finish(r.status);
   location.assign(r.url);
  }catch{finish('NAVIGATEUR')}
 };
}
window.addEventListener('pageshow',e=>{
 if(e.persisted){try{sessionStorage.removeItem(slot)}catch{}finish('RETOUR-MANUEL')}
});
try{init()}catch{finish('STOCKAGE')}
