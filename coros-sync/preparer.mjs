import {home,prepare,key} from './prepare.mjs';
const $=id=>document.getElementById(id);
const button=$('go'),heading=$('heading'),guide=$('guide'),code=$('code'),after=$('after');
function finish(status){
 const done=['PRET','DEJA-PRET'].includes(status);
 heading.textContent=done?'Application enregistrée':'Préparation interrompue';
 guide.textContent=done?'Ton compte reste déconnecté. Conserve les données de Chrome pour la suite.':
  'Ne relance pas la demande. Le code ci-dessous indique l’étape à vérifier.';
 code.textContent='R21D · EU · '+status;
 button.textContent='Copier le résultat';button.disabled=false;
 after.textContent='Colle cette seule ligne dans la conversation.';
 button.onclick=async()=>{
  try{await navigator.clipboard.writeText(code.textContent);button.disabled=true;button.textContent='Résultat copié'}
  catch{after.textContent='Appui long sur la ligne verte pour la copier, puis colle-la dans la conversation.'}
 };
}
function start(){
 if(location.search||location.hash)history.replaceState(null,'',location.pathname);
 if(location.href!==home+'preparer.html'||!window.isSecureContext||window.top!==window.self){
  finish('ADRESSE');return;
 }
 if(!navigator.locks?.request||!crypto.subtle||typeof AbortSignal.timeout!=='function'){finish('NAVIGATEUR');return}
 heading.textContent='Enregistrer l’application';
 guide.textContent='En appuyant, tu autorises la création d’un identifiant public de CycloCoach AI chez COROS Europe. Si Chrome le possède déjà, il sera réutilisé.';
 after.textContent='Aucun mot de passe à saisir. Aucune séance ne sera lue ou modifiée.';
 button.textContent='Enregistrer CycloCoach AI';button.disabled=false;
 button.onclick=async()=>{
  button.disabled=true;button.textContent='Vérification en cours…';
  heading.textContent='Garde cet onglet ouvert';
  guide.textContent='Vérification de la passerelle européenne et préparation de l’application. Une seule demande est possible.';
  try{
   const status=await navigator.locks.request(key,{ifAvailable:true},async lock=>lock?prepare(window.localStorage):'AUTRE-ONGLET');
   finish(status);
  }catch{finish('STOCKAGE')}
 };
}
start();
