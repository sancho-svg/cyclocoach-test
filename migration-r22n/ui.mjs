import {inspect,line} from './inventory.mjs';
const go=document.getElementById('go'),out=document.getElementById('result'),info=document.getElementById('after');
const allowed=location.origin==='https://sancho-svg.github.io'&&location.pathname==='/cyclocoach-test/migration-r22n/audit.html'&&isSecureContext&&window.top===window.self;
function action(s,fn){go.textContent=s;go.disabled=!fn;go.onclick=fn??null}
if(allowed){
 let done=false;const finish=(r)=>{if(done)return;done=true;clearTimeout(timer);out.textContent=line(r);info.textContent='Contrôle terminé. Aucun contenu ouvert. Rien n’a été modifié.';action('Copier le résultat',async()=>{try{await navigator.clipboard.writeText(out.textContent);action('Résultat copié',null)}catch{info.textContent='Copie la ligne du résultat par appui long.'}})};
 const timer=setTimeout(()=>finish({status:'TIMEOUT'}),45000);
 action('Interrompre',()=>finish({status:'INTERROMPU'}));inspect(globalThis,()=>!done).then(finish,()=>finish({status:'REVIEW'}));
}else{out.textContent='Adresse non autorisée.';action('Indisponible',null)}
