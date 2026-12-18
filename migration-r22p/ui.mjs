const go=document.getElementById('go'),out=document.getElementById('result'),info=document.getElementById('after');
const allowed=location.origin==='https://sancho-svg.github.io'&&location.pathname==='/cyclocoach-test/migration-r22p/audit.html'&&isSecureContext&&window.top===window.self;
function action(s,fn){go.textContent=s;go.disabled=!fn;go.onclick=fn??null}
if(allowed){
 let worker,timer,phase='LOAD',done=false;
 const finish=code=>{if(done)return;done=true;clearTimeout(timer);worker?.terminate();out.textContent=code;info.textContent='Contrôle terminé. Rien n’a été modifié.';action('Copier le résultat',async()=>{try{await navigator.clipboard.writeText(code);action('Résultat copié',null)}catch{info.textContent='Copie la ligne du résultat par appui long.'}})};
 try{worker=new Worker('./worker.js');worker.onmessage=({data:r})=>{if(r.type==='progress'){phase=r.phase;info.textContent='Vérification : '+phase}else if(r.type==='result')finish(r.code)};worker.onerror=()=>finish('R22P · WORKER-'+phase+' · NON-ACTIVE');
 action('Interrompre',()=>finish('R22P · INTERROMPU · NON-ACTIVE'));timer=setTimeout(()=>finish('R22P · TIMEOUT-'+phase+' · NON-ACTIVE'),300000);worker.postMessage({type:'audit'});}
 catch{finish('R22P · WORKER-LOAD · NON-ACTIVE')}
}else{out.textContent='Adresse non autorisée.';action('Indisponible',null)}
