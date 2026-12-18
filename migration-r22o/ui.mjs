const go=document.getElementById('go'),out=document.getElementById('result'),info=document.getElementById('after');
const allowed=location.origin==='https://sancho-svg.github.io'&&location.pathname==='/cyclocoach-test/migration-r22o/audit.html'&&isSecureContext&&window.top===window.self;
function action(s,fn){go.textContent=s;go.disabled=!fn;go.onclick=fn??null}
if(allowed){
 let done=false,phase='LOAD';const finish=code=>{if(done)return;done=true;clearTimeout(timer);out.textContent=code;info.textContent='Contrôle terminé. Rien n’a été modifié.';action('Copier le résultat',async()=>{try{await navigator.clipboard.writeText(code);action('Résultat copié',null)}catch{info.textContent='Copie la ligne du résultat par appui long.'}})};
 const timer=setTimeout(()=>finish('R22O · TIMEOUT-'+phase+' · NON-ACTIVE'),300000);
 action('Interrompre',()=>finish('R22O · INTERROMPU · NON-ACTIVE'));
 import('./audit.mjs').then(async m=>finish(m.line(await m.audit(p=>{phase=p;info.textContent='Vérification : '+p},()=>!done)))).catch(()=>finish('R22O · REVIEW-'+phase+' · NON-ACTIVE'));
}else{out.textContent='Adresse non autorisée.';action('Indisponible',null)}
