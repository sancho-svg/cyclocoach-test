const $=id=>document.getElementById(id),go=$('go'),result=$('result'),after=$('after');
const allowed=location.origin==='https://sancho-svg.github.io'&&location.pathname==='/cyclocoach-test/migration-r22i/audit.html'&&isSecureContext&&window.top===window.self;
let w,timer;
function action(label,fn){go.textContent=label;go.disabled=!fn;go.onclick=fn??null}
function finish(code){clearTimeout(timer);w?.terminate();w=null;result.textContent='R22I · '+code+' · NON-ACTIVE';after.textContent='Aucune modification demandée.';action('Copier le résultat',async()=>{try{await navigator.clipboard.writeText(result.textContent);action('Résultat copié',null)}catch{after.textContent='Copie la ligne par appui long.'}})}
if(allowed)action('Lancer le contrôle',()=>{try{
 w=new Worker('./old-worker.mjs',{type:'module'});result.textContent='Contrôle en cours…';action('Interrompre',()=>finish('INTERROMPU'));
 timer=setTimeout(()=>finish('TIMEOUT'),300000);w.onerror=()=>finish('WORKER');
 w.onmessage=({data:r})=>{if(r.type==='progress'){result.textContent='Contrôle '+r.n+'/'+r.total;return}if(r.type!=='result')return;if(r.status!=='OK'||!(/^[a-f0-9]{64}$/.test(r.proof))||!(/^(?:[01]{4}|REVIEW|ROOT-INTEGRITE|ROOT-CHANGED)$/.test(r.root)))return finish('SOURCE-REVIEW');
  clearTimeout(timer);w.terminate();w=null;result.textContent='Sources vérifiées.';after.textContent='La comparaison finale sera effectuée dans le nouvel espace, sans nouveau fichier.';
  action('Comparer avec la copie migrée',()=>{location.href='https://cyclocoach-ai-sancho.github.io/continuity/compare.html#'+r.proof+'.'+r.root});
 };w.postMessage({type:'audit'});
}catch{finish('WORKER')}});else result.textContent='Adresse non autorisée.';
