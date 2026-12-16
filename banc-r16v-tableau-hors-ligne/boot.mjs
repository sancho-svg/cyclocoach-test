import '../banc-r16t-coach-comparaisons/app.mjs';
const $=id=>document.getElementById(id);
const status=$('cacheState'),prepare=$('prepareOffline'),check=$('checkOffline');
let busy=false;
const supported='serviceWorker'in navigator&&globalThis.isSecureContext;
const refresh=()=>{prepare.disabled=!supported||busy||!navigator.onLine;check.disabled=!supported||busy||!navigator.serviceWorker.controller};
function request(worker,type){return new Promise((ok,no)=>{const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();no(Error('délai de vérification dépassé'))},120000);channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();if(e.data?.version!=='R16V-P1'||e.data?.ok!==true)no(Error(e.data?.reason??'cache non vérifié'));else ok(e.data)};worker.postMessage({type},[channel.port2])})}
async function run(repair){
 if(busy||!supported)return;
 busy=true;refresh();status.textContent='Vérification des ressources publiques…';
 try{
  if(repair){
   if(!navigator.onLine)throw Error('connexion requise pour préparer');
   await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
   await new Promise((ok,no)=>{const timer=setTimeout(()=>no(Error('installation non confirmée')),120000);navigator.serviceWorker.ready.then(r=>{clearTimeout(timer);ok(r)},e=>{clearTimeout(timer);no(e)})});
   if(!navigator.serviceWorker.controller)await new Promise((ok,no)=>{const timer=setTimeout(()=>{navigator.serviceWorker.removeEventListener('controllerchange',on);no(Error('activation non confirmée'))},30000);function on(){if(navigator.serviceWorker.controller){clearTimeout(timer);navigator.serviceWorker.removeEventListener('controllerchange',on);ok()}}navigator.serviceWorker.addEventListener('controllerchange',on);on()});
  }
  const worker=navigator.serviceWorker.controller;if(!worker)throw Error('page non contrôlée');
  const r=await request(worker,repair?'prepare':'verify');
  status.textContent=r.checked+' / '+r.total+' ressources vérifiées. Démarrage hors connexion préparé.';
 }catch(e){status.textContent='Préparation non confirmée : '+String(e.message).slice(0,120)}
 finally{busy=false;refresh()}
}
prepare.onclick=()=>run(true);check.onclick=()=>run(false);
if(supported)navigator.serviceWorker.addEventListener('controllerchange',refresh);
window.addEventListener('online',refresh);window.addEventListener('offline',refresh);
$('module').textContent='R16V-P1 prêt.';refresh();
if(supported&&navigator.serviceWorker.controller)run(false);
