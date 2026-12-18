const $=id=>document.getElementById(id),go=$('go'),out=$('result'),info=$('after');
const allowed=location.origin==='https://sancho-svg.github.io'&&location.pathname==='/cyclocoach-test/migration-r22m/audit.html'&&isSecureContext&&window.top===window.self;
let worker,timer,phase='LOAD';
function action(s,fn){go.textContent=s;go.disabled=!fn;go.onclick=fn??null}
function finish(code,msg,states){
 clearTimeout(timer);worker?.terminate();worker=null;out.textContent='R22M · '+code+' · NON-ACTIVE';info.textContent=msg;
 if(states){$('facts').hidden=false;const labels={C:'Données sportives couvertes',D:'Écart à examiner',E:'Absente ou vide',R:'Vérification refusée'};for(let i=0;i<4;i++)$('s'+i).textContent=labels[states[i]]}
 action('Copier le résultat',async()=>{try{await navigator.clipboard.writeText(out.textContent);action('Résultat copié',null)}catch{info.textContent='Copie la ligne du résultat par appui long.'}});
}
if(allowed){try{
 worker=new Worker('./worker.js');worker.onmessage=({data:r})=>{if(r.type==='progress'){phase=r.phase;return}if(r.type==='result'){if(r.status==='OK'&&/^[CDER]{4}$/.test(r.states))finish('GEN-'+r.states,'Contrôle terminé. Rien n’a été modifié ni supprimé.',r.states);else finish(r.status,'Contrôle refusé. Conserve les sauvegardes.')}};
 worker.onerror=()=>finish('WORKER-'+phase,'Contrôle indisponible. Conserve les sauvegardes.');
 action('Interrompre',()=>finish('INTERROMPU','Aucune modification demandée.'));
 timer=setTimeout(()=>finish('TIMEOUT-'+phase,'Contrôle interrompu. Conserve les sauvegardes.'),300000);
 worker.postMessage({type:'audit'});
}catch{finish('WORKER-'+phase,'Contrôle indisponible. Conserve les sauvegardes.')}}else{out.textContent='Adresse non autorisée.';action('Indisponible',null)}
