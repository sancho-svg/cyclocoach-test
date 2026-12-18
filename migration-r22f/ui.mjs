import {inspectMetadata,line} from './inventory.mjs';
const go=document.getElementById('go'),result=document.getElementById('result'),after=document.getElementById('after');
const allowed=location.origin==='https://sancho-svg.github.io'&&location.pathname==='/cyclocoach-test/migration-r22f/index.html'&&isSecureContext&&window.top===window.self;
function finish(code){result.textContent=code;go.disabled=false;go.textContent='Copier le résultat';go.onclick=async()=>{try{await navigator.clipboard.writeText(code);go.disabled=true;go.textContent='Résultat copié'}catch{after.textContent='Copie la ligne du résultat par appui long.'}}}
if(!allowed)result.textContent='Adresse non autorisée.';
else{
 let finished=false;const complete=code=>{if(finished)return;finished=true;clearTimeout(timer);finish(code)};
 const timer=setTimeout(()=>complete('R22F · TIMEOUT'),30000);
 inspectMetadata().then(r=>complete(r.status==='OK'?line(r):'R22F · '+r.status),()=>complete('R22F · REVIEW'));
}
