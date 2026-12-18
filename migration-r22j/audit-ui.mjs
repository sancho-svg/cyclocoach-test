import {parseToken} from './delta-proof.mjs';
const $=id=>document.getElementById(id),go=$('go'),result=$('result'),after=$('after');
const allowed=location.origin==='https://sancho-svg.github.io'&&location.pathname==='/cyclocoach-test/migration-r22j/audit.html'&&isSecureContext&&window.top===window.self;
const token=location.hash.slice(1),parsed=parseToken(token);if(location.hash)history.replaceState(null,'',location.pathname);
let w,timer;
function action(label,fn){go.textContent=label;go.disabled=!fn;go.onclick=fn??null}
function finish(code){clearTimeout(timer);w?.terminate();w=null;result.textContent='R22J · '+code+' · NON-ACTIVE';after.textContent='Aucune modification. Conserve les deux espaces.';action('Copier le résultat',async()=>{try{await navigator.clipboard.writeText(result.textContent);action('Résultat copié',null)}catch{after.textContent='Copie la ligne par appui long.'}})}
if(allowed&&parsed){try{w=new Worker('./delta-old-worker.mjs',{type:'module'});action('Interrompre',()=>finish('INTERROMPU'));timer=setTimeout(()=>finish('TIMEOUT'),300000);w.onerror=()=>finish('WORKER');
 w.onmessage=({data:r})=>{if(r.type==='progress'){result.textContent='Contrôle '+r.n+'/'+r.total;return}if(r.type!=='result')return;
 if(!['IDENTIQUE','BASE-ECART','ANCIEN-PLUS-COURT','PREFIXE-ECART','PREFIXE-OK'].includes(r.status))return finish('REVIEW');
 finish(r.status+' · N-'+(r.plus??'X')+' · FIT-'+r.represented+'-'+r.unrepresented+'-'+r.missing+' · REG-'+r.settings+'-'+Number(r.unknownSettings));
 };w.postMessage({type:'audit',token})
}catch{finish('WORKER')}}else finish('LIEN-INVALIDE');
