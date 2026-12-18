const $=id=>document.getElementById(id),go=$('go'),pass=$('pass'),repeat=$('repeat'),result=$('result'),after=$('after');
const allowed=location.origin==='https://sancho-svg.github.io'&&location.pathname==='/cyclocoach-test/migration-r22k/export.html'&&isSecureContext&&window.top===window.self;
function enable(){go.disabled=!(allowed&&[...pass.value].length>=12&&pass.value===repeat.value)}
pass.oninput=repeat.oninput=enable;enable();
let worker;
function error(code){worker?.terminate();result.textContent='R22K · '+code+' · NON-ACTIVE';after.textContent='Aucun fichier créé. Conserve les anciens fichiers.';go.disabled=true}
go.onclick=()=>{if(go.disabled)return;go.disabled=true;const secret=pass.value;pass.value=repeat.value='';pass.disabled=repeat.disabled=true;result.textContent='Lecture et chiffrement…';
 try{worker=new Worker('./export-k-worker.mjs',{type:'module'});worker.onerror=()=>error('WORKER');
 worker.onmessage=({data:r})=>{if(r.type!=='result')return;if(r.status!=='OK'||!(r.blob instanceof Blob))return error(r.status);worker.terminate();const blob=r.blob;result.textContent='Complément chiffré vérifié.';after.textContent='Un FIT, deux groupes de réglages et le lien avec la base initiale. Conserve la phrase secrète.';go.textContent='Télécharger le complément privé';go.disabled=false;
 go.onclick=()=>{const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='CycloCoach-complement-PRIVE.ccdelta';a.click();setTimeout(()=>URL.revokeObjectURL(u),60000);result.textContent='R22K · EXPORT-VERIFIE';after.textContent='Conserve le fichier dans Téléchargements. Ne le transmets pas ici.';go.disabled=true}
 };worker.postMessage({type:'export',pass:secret});
 }catch{error('WORKER')}
};
