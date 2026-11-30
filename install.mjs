const button=document.querySelector('#install'),status=document.querySelector('#offline');let prompt;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e;button.hidden=false;});
button.addEventListener('click',async()=>{if(!prompt)return;try{await prompt.prompt();await prompt.userChoice;}finally{prompt=null;button.hidden=true;}});
window.addEventListener('appinstalled',()=>{button.hidden=true;});
if('serviceWorker' in navigator&&window.isSecureContext){navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{status.textContent='Ressources hors connexion préparées. Pense à sauvegarder tes données.';}).catch(()=>{status.textContent='Mode hors connexion indisponible : vérifie la connexion et recharge.';});}else status.textContent='Installation : ouvrir depuis HTTPS ou localhost.';

const storageButton=document.querySelector('#protectStorage'),storageStatus=document.querySelector('#storageStatus');
async function storageInfo(){try{const persistent=await navigator.storage?.persisted?.();const estimate=await navigator.storage?.estimate?.();storageStatus.textContent=(persistent?'Stockage persistant accordé.':'Stockage persistant non confirmé : sauvegardes indispensables.')+(estimate?.usage!=null?' Espace utilisé sur cette origine : '+(estimate.usage/1048576).toFixed(1)+' Mo.':'');}catch{storageStatus.textContent='État du stockage indisponible.';}}
storageButton.addEventListener('click',async()=>{try{if(navigator.storage?.persist)await navigator.storage.persist();}catch{}await storageInfo();});
storageInfo();
