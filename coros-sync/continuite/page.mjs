import {prepare,finish,ready} from './essai.mjs';
const $=id=>document.getElementById(id),go=$('go'),stage='cyclocoach-r21j-reload-v1';
const worker=new URL('./horsligne.js',location.href).href;
const scope=new URL('./',location.href).href;
const guard=(ok,message)=>{if(!ok)throw Error(message)};
const codes=['CHIFFREMENT','CLE','BASE','PREPARATION','COUPURE','REPRISE','VERROU','NETTOYAGE','DOUBLON','ROTATION','RESEAU','CACHE','CONTROLE','RETOUR','NAVIGATEUR'];
function view(n,title,guide,note){
 $('step').textContent='Étape '+n+' sur 3';$('heading').textContent=title;
 $('guide').textContent=guide;$('note').textContent=note;
}
function action(label,fn){
 go.disabled=false;go.textContent=label;
 go.onclick=async()=>{go.disabled=true;go.textContent='Vérification…';try{await fn()}catch(e){fail(e)}};
}
function report(status){
 const line='R21J · SIM · '+status;
 $('code').textContent=line;
 action('Copier le résultat',async()=>{
  try{await navigator.clipboard.writeText(line);go.textContent='Résultat copié'}
  catch{$('note').textContent='Appui long sur la ligne verte pour la copier.';go.textContent='Copie manuelle'}
 });
}
function fail(e){
 try{sessionStorage.removeItem(stage)}catch{}
 const reason=codes.includes(e?.message)?e.message:'NAVIGATEUR';
 view(3,'Contrôle interrompu','Tu peux réactiver Internet. Transmets le code ci-dessous.','Aucune connexion au compte. Aucun identifiant à copier.');
 report(reason);
}
function ping(sw){
 return new Promise((ok,no)=>{
  const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();no(Error('CACHE'))},12000);
  channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();ok(e.data)};
  sw.postMessage('R21J-CHECK',[channel.port2]);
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
  const timer=setTimeout(()=>no(Error('CACHE')),25000);
  w.onstatechange=()=>{if(w.state==='activated'){clearTimeout(timer);ok()}else if(w.state==='redundant'){clearTimeout(timer);no(Error('CACHE'))}};
  w.onstatechange();
 });
 return check();
}
async function begin(){
 if(!navigator.onLine){$('guide').textContent='Rétablis Internet avant de préparer ce premier écran.';action('Préparer le test',begin);return}
 view(1,'Préparation en cours','Vérification des ressources et du stockage de Chrome.','Garde Internet activé pour cette étape.');
 const count=await install();await prepare();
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
 ready();
 const raw=sessionStorage.getItem(stage);sessionStorage.removeItem(stage);
 if(!raw){action('Préparer le test',begin);return}
 view(3,'Relecture en cours','La page vient de redémarrer. Vérification des données fictives.','Attends le résultat avant de réactiver Internet.');
 const dt=Date.now()-Number(raw);
 guard(dt>=0&&dt<=300000,'RETOUR');
 let signal=navigator.onLine;
 window.addEventListener('online',()=>{signal=true},{once:true});
 guard(navigator.serviceWorker.controller?.scriptURL===worker,'CONTROLE');
 await check();
 await finish();
 guard(!signal&&!navigator.onLine,'RESEAU');
 view(3,'Tu peux réactiver Internet','Session fictive relue, renouvellement simulé une seule fois et doublon écarté. La base de test a été supprimée.','Colle uniquement la ligne verte dans la conversation.');
 report('HORS-LIGNE · REPRISE-OK · ROTATION-1 · UNIQUE · EFFACE');
}
run().catch(fail);
