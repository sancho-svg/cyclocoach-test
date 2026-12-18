import {home} from './prepare.mjs';
import {eligible} from './controle.mjs';
import {startTemporary,rideSlot as slot,slot as first,localSlot} from './temporaire.mjs?v=21l';
import {week} from './semaine.mjs';
import {protect} from './protection.mjs';
const $=id=>document.getElementById(id);
const go=$('go');
function stop(reason){
 $('heading').textContent='Essai interrompu';
 $('guide').textContent='Ne crée pas de nouvel identifiant. Transmets le résultat ci-dessous.';
 $('terms').hidden=true;$('after').textContent='Ne transmets aucune adresse de connexion.';
 const line='R21L · EU · '+reason;
 $('code').textContent=line;go.disabled=false;go.textContent='Copier le résultat';
 go.onclick=async()=>{
  try{await navigator.clipboard.writeText(line);go.disabled=true;go.textContent='Résultat copié'}
  catch{$('after').textContent='Appui long sur la ligne verte pour la copier.'}
 };
}
function preflight(){
 return new Promise(resolve=>{
  let w,t;
  const end=code=>{clearTimeout(t);w?.terminate();resolve(code)};
  try{
   w=new Worker(new URL('./ajout-local.mjs',import.meta.url),{type:'module'});
   w.onmessage=e=>end(e.data.code);w.onerror=()=>end('INDEX');
   t=setTimeout(()=>end('INDEX'),60000);w.postMessage({type:'check'});
  }catch{end('INDEX')}
 });
}
function start(){
 if(location.origin+location.pathname!==home+'ajout.html'||!isSecureContext||window.top!==window.self)return stop('ADRESSE');
 if(location.search||location.hash)history.replaceState(null,'',location.pathname);
 if(!eligible(localStorage))return stop('CONTEXTE');
 if([slot,first,localSlot].some(k=>sessionStorage.getItem(k)!==null)){
  for(const k of [slot,first,localSlot])sessionStorage.removeItem(k);
  return stop('RETOUR-MANUEL');
 }
 const span=week(Date.now()),fr=d=>d.split('-').reverse().join('/');
 $('period').textContent='Du '+fr(span.first)+' au '+fr(span.last)+' inclus · heure de Paris';
 go.textContent='Rechercher et lire un FIT';go.disabled=false;
 go.onclick=async e=>{
  if(!e.isTrusted||go.disabled)return;
  if(!navigator.onLine){$('after').textContent='Rétablis Internet avant de continuer.';return}
  go.disabled=true;go.textContent='Préparation du retour…';
  try{
   if(!navigator.locks)return stop('VERROU');
   go.textContent='Vérification locale…';
   const code=await preflight();
   if(code!=='INDEX-OK')return stop(code);
   if(!await protect().catch(()=>false))return stop('PROTECTION');
   go.textContent='Ouverture de COROS…';
   const r=await startTemporary(localStorage,sessionStorage,'READ-LATEST-UNMATCHED',fetch,Date.now(),true,null,null,span);
   if(r.status)return stop(r.status);
   location.assign(r.url);
  }catch{stop('NAVIGATEUR')}
 };
}
window.addEventListener('pageshow',e=>{
 if(e.persisted){try{sessionStorage.removeItem(localSlot)}catch{}stop('RETOUR-MANUEL')}
});
try{start()}catch{stop('STOCKAGE')}
