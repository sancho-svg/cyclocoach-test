import {home,key} from './prepare.mjs';
import {local,replaceOnce} from './reprise.mjs';
const $=id=>document.getElementById(id);
const button=$('go'),heading=$('heading'),guide=$('guide'),code=$('code'),after=$('after');
function show(line){
 heading.textContent=line.includes('PRET')?'Identifiant public disponible':'Résultat à vérifier';
 guide.textContent=line.endsWith('CONTEXTE')?'Demande R21D introuvable dans ce navigateur. Aucune inscription envoyée.':
  'Garde les données de Chrome. Le résultat ci-dessous ne contient aucun identifiant.';
 code.textContent=line;
 after.textContent='Colle cette seule ligne dans la conversation.';
 button.textContent='Copier le résultat';button.disabled=false;
 button.onclick=async()=>{
  try{await navigator.clipboard.writeText(line);button.disabled=true;button.textContent='Résultat copié'}
  catch{after.textContent='Appui long sur la ligne verte pour la copier.'}
 };
}
function start(){
 if(location.search||location.hash)history.replaceState(null,'',location.pathname);
 if(location.href!==home+'reprise.html'||!window.isSecureContext||window.top!==window.self)return show('R21D2 · EU · ADRESSE');
 if(!navigator.locks?.request||!crypto.subtle||typeof AbortSignal.timeout!=='function')return show('R21D2 · EU · NAVIGATEUR');
 const state=local(window.localStorage);
 if(state.report)return show(state.report);
 heading.textContent='Uniquement après le résultat R21D « REPONSE »';
 guide.textContent='COROS a peut-être déjà créé un identifiant que R21D n’a pas conservé. En appuyant, tu acceptes une seule nouvelle demande. Elle peut créer un deuxième identifiant public pour l’application.';
 button.disabled=false;button.textContent='Autoriser une nouvelle demande';
 after.textContent='Internet activé. Si tu ne souhaites pas relancer, ferme simplement cet onglet.';
 button.onclick=async()=>{
  button.disabled=true;button.textContent='Demande en cours…';
  heading.textContent='Garde cet onglet ouvert';guide.textContent='Vérification puis demande unique à COROS Europe.';
  after.textContent='Ne recharge pas la page.';
  try{show(await navigator.locks.request(key,{ifAvailable:true},async lock=>lock?replaceOnce(window.localStorage,true):'R21D2 · EU · AUTRE-ONGLET'))}
  catch{show('R21D2 · EU · STOCKAGE')}
 };
}
try{start()}catch{show('R21D2 · EU · STOCKAGE')}
