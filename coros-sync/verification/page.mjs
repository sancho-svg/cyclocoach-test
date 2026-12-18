import {display,clear} from './affichage.mjs';
const $=id=>document.getElementById(id),go=$('go'),stage='cyclocoach-r21m-reload-v1';
const worker=new URL('./horsligne.js',location.href).href;
const scope=new URL('./',location.href).href;
const guard=(ok,message)=>{if(!ok)throw Error(message)};
const codes=['HISTORIQUE','SAUVEGARDE','DECALAGE','STABILITE','COPIE','MODIFIE','LECTURE','ATTENTE','CHIFFREMENT','CLE','BASE','PREPARATION','COUPURE','REPRISE','VERROU','NETTOYAGE','DOUBLON','ROTATION','RESEAU','CACHE','CONTROLE','RETOUR','NAVIGATEUR'];
function view(n,title,guide,note){
 $('step').textContent='Étape '+n+' sur 3';$('heading').textContent=title;
 $('guide').textContent=guide;$('note').textContent=note;
}
function action(label,fn){
 go.disabled=false;go.textContent=label;
 go.onclick=async()=>{go.disabled=true;go.textContent='Vérification…';try{await fn()}catch(e){fail(e)}};
}
function report(status){
 const line='R21M · '+status;
 $('code').textContent=line;
 action('Copier le résultat',async()=>{
  try{await navigator.clipboard.writeText(line);go.textContent='Résultat copié'}
  catch{$('note').textContent='Appui long sur la ligne verte pour la copier.';go.textContent='Copie manuelle'}
 });
}
function fail(e){
 clear();
 try{sessionStorage.removeItem(stage)}catch{}
 const reason=codes.includes(e?.message)?e.message:'NAVIGATEUR';
 view(3,'Contrôle interrompu','Tu peux réactiver Internet. Transmets le code ci-dessous.','Aucun changement de tes archives. Copie uniquement la ligne verte.');
 report(reason);
}
function ping(sw){
 return new Promise((ok,no)=>{
  const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();no(Error('CACHE'))},25000);
  channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();ok(e.data)};
  sw.postMessage('R21M-CHECK',[channel.port2]);
 });
}
async function check(){
 const reg=await navigator.serviceWorker.getRegistration(location.href);
 guard(reg?.scope===scope&&reg.active?.scriptURL===worker&&reg.active.state==='activated','CONTROLE');
 const result=await ping(reg.active);
 guard(result?.ready===true&&result.count>0,'CACHE');
 return result.count;
}
async function install(){
 guard('serviceWorker' in navigator,'CONTROLE');
 const reg=await navigator.serviceWorker.register(worker,{scope,updateViaCache:'none'});
 const w=reg.installing||reg.waiting||reg.active;
 guard(w&&w.scriptURL===worker,'CONTROLE');
 if(w.state!=='activated')await new Promise((ok,no)=>{
  const timer=setTimeout(()=>no(Error('CACHE')),60000);
  w.onstatechange=()=>{if(w.state==='activated'){clearTimeout(timer);ok()}else if(w.state==='redundant'){clearTimeout(timer);no(Error('CACHE'))}};
  w.onstatechange();
 });
 return check();
}
async function begin(){
 if(!navigator.onLine){$('guide').textContent='Rétablis Internet avant de préparer ce premier écran.';action('Préparer le test',begin);return}
 view(1,'Préparation en cours','Vérification des ressources et du stockage de Chrome.','Garde Internet activé pour cette étape.');
 const count=await install();
 view(2,'Coupe Internet maintenant',count+' fichiers vérifiés. Coupe le Wi-Fi et les données mobiles, puis appuie sur le bouton.','La page va se recharger toute seule. Ne ferme pas cet onglet.');
 async function reload(){
  if(navigator.onLine){
   $('guide').textContent='Chrome détecte encore Internet. Vérifie le Wi-Fi et les données mobiles, puis réessaie.';
   action('Tester hors connexion',reload);return;
  }
  await check();
  sessionStorage.setItem(stage,String(Date.now()));
  location.reload();
 }
 action('Tester hors connexion',reload);
}
async function run(){
 guard(window.top===window.self&&isSecureContext&&!location.search,'NAVIGATEUR');

 const raw=sessionStorage.getItem(stage);sessionStorage.removeItem(stage);
 if(!raw){
  if(!navigator.onLine&&navigator.serviceWorker?.controller?.scriptURL===worker){
   await check();
   view(2,'Page disponible hors connexion','Comparer le dernier FIT de ton historique à sa sauvegarde locale.','Aucune modification de tes données.');
   action('Vérifier le dernier ajout',verify);
  }else action('Préparer le test',begin);
  return;
 }

 const dt=Date.now()-Number(raw);
 guard(dt>=0&&dt<=300000,'RETOUR');
 await verify();
}
function readLocal(){
 return new Promise((ok,no)=>{
  const w=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
  let timer;
  const done=(msg,data)=>{clearTimeout(timer);w.terminate();if(msg)no(Error(msg));else ok(data)};
  const reset=()=>{clearTimeout(timer);timer=setTimeout(()=>done('ATTENTE'),120000)};
  const labels={HISTORIQUE:'Lecture de la collection locale',SAUVEGARDE:'Vérification de la sauvegarde',
   COPIE:'Comparaison des deux fichiers',DOUBLON:'Contrôle du doublon sans écriture',STABILITE:'Dernière vérification'};
  w.onmessage=({data})=>{
   if(data.step){elStep(labels[data.step]);reset();return}
   if(data.result)done(null,data.result);else done(data.error||'LECTURE');
  };
  w.onerror=w.onmessageerror=()=>done('LECTURE');
  reset();w.postMessage('R21M-READ');
 });
}
function elStep(text){$('guide').textContent=text+'…'}
async function verify(){
 let online=navigator.onLine;
 const changed=()=>{online=true};
 window.addEventListener('online',changed);
 try{
  guard(!online,'RESEAU');
  guard(navigator.serviceWorker.controller?.scriptURL===worker,'CONTROLE');
  view(3,'Relecture hors connexion','Vérification des fichiers de la page.','Garde cet onglet ouvert et attends le résultat avant de réactiver Internet.');
  await check();guard(!online&&!navigator.onLine,'RESEAU');
  const summary=await readLocal();
  guard(!online&&!navigator.onLine,'RESEAU');
  display(summary);
  $('intro').hidden=true;
  view(3,'Tu peux réactiver Internet','Le FIT et sa sauvegarde locale sont identiques. Une tentative de réimport a été reconnue comme doublon, sans écriture.','Les mesures restent sur ton téléphone. Colle seulement la ligne verte dans notre conversation.');
  report('HORS-LIGNE · FIT-OK · COPIE-OK · UNIQUE');
 }finally{window.removeEventListener('online',changed)}
}
window.addEventListener('pagehide',clear);
run().catch(fail);
