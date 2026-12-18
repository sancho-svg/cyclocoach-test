import {seal,unseal,fingerprint,counts} from './bundle.mjs';
import {readContext} from './source.mjs';
const $=id=>document.getElementById(id),go=$('go'),pass=$('pass'),repeat=$('repeat'),result=$('result'),after=$('after');
const allowed=location.origin==='https://sancho-svg.github.io'&&location.pathname==='/cyclocoach-test/migration-r22g/export.html'&&isSecureContext&&window.top===window.self;
function enable(){go.disabled=!(allowed&&[...pass.value].length>=12&&pass.value===repeat.value)}
pass.oninput=repeat.oninput=enable;enable();
let busy=false;
go.onclick=async()=>{if(busy||go.disabled)return;busy=true;go.disabled=true;const secret=pass.value;pass.value=repeat.value='';pass.disabled=repeat.disabled=true;result.textContent='Lecture et chiffrement…';
 try{
  const p=await readContext(),blob=await seal(p,secret),q=await unseal(blob,secret);
  if(await fingerprint(p)!==await fingerprint(q))throw Error('VERIFY');
  const n=counts(q);result.textContent='Sauvegarde chiffrée vérifiée.';after.textContent='Confirmations : '+n.calendar+' · Sensations : '+n.wellbeing+' · Disponibilités : '+n.availability+'. Conserve la phrase secrète.';
  go.textContent='Télécharger le fichier privé';go.disabled=false;go.onclick=()=>{const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='CycloCoach-contexte-PRIVE.cccontext';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);result.textContent='R22G · EXPORT-VERIFIE';after.textContent='Vérifie que CycloCoach-contexte-PRIVE.cccontext est dans Téléchargements. Ne le transmets pas ici.';go.disabled=true};
 }catch{result.textContent='R22G · EXPORT-REFUSE';after.textContent='Aucun fichier créé. Recharge la page pour réessayer.'}
};
