import {inspectPublic} from './regional.mjs';
const $=id=>document.getElementById(id);
const button=$('go'),code=$('code');
let phase='ready',run=0,controller=null;
function reset(){
 phase='ready';button.textContent='Vérifier la connexion COROS';button.disabled=false;
 $('heading').textContent='Test sans identifiant';
 $('guide').textContent='Appuie une fois pour vérifier si Chrome peut lire les informations publiques de COROS.';
 $('after').textContent='Aucun mot de passe à saisir.';
}
reset();
button.onclick=async()=>{
 if(phase==='done'){
  try{
   await navigator.clipboard.writeText(code.textContent);button.disabled=true;button.textContent='Code copié';
   $('after').textContent='Reviens dans la conversation et colle ce code.';
  }catch{
   $('after').textContent='Copie manuellement la ligne verte par un appui long, puis colle-la dans la conversation.';
  }
  return;
 }
 if(phase==='busy'){
  run++;controller.abort();reset();$('heading').textContent='Test interrompu';return;
 }
 phase='busy';const id=++run;controller=new AbortController();const {signal}=controller;
 button.textContent='Interrompre';$('after').textContent='Laisse cette page ouverte.';
 $('heading').textContent='Vérification en cours';
 try{
  const result=await inspectPublic((i,n)=>{
   if(id===run)$('guide').textContent='Lecture du document '+i+' sur '+n+'…';
  },(url,options)=>{
   if(signal.aborted)throw Error('interrupted');
   const local=new AbortController(),cancel=()=>local.abort();
   options.signal.addEventListener('abort',cancel,{once:true});signal.addEventListener('abort',cancel,{once:true});
   return fetch(url,{...options,signal:local.signal});
  });
  if(id!==run)return;
  phase='done';
  $('heading').textContent=result.aligned?'Informations publiques compatibles':result.available?'Réponse à vérifier':'Lecture incomplète';
  $('guide').textContent='Transmets cette ligne à ChatGPT. Ton compte reste déconnecté de CycloCoach AI.';
  code.textContent=result.code;button.textContent='Copier le code';
  $('after').textContent='Aucune photo nécessaire. Pour refaire le test, recharge la page.';
 }catch{if(id===run){reset();$('heading').textContent='Test indisponible';$('guide').textContent='Recharge dans Chrome avec Internet activé.'}}
};
