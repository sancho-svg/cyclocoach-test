import {build} from './source.mjs';
import {seal,unseal,fingerprint} from './container.mjs';
const $=id=>document.getElementById(id),go=$('go'),out=$('result'),info=$('after'),pass=$('pass'),repeat=$('repeat');
const allowed=location.origin==='https://sancho-svg.github.io'&&location.pathname==='/cyclocoach-test/migration-r22q/export.html'&&isSecureContext&&window.top===window.self;
let busy=false,active=true;
function action(label,fn){go.textContent=label;go.disabled=!fn;go.onclick=fn??null}
function ready(){if(busy)return;action('Préparer la sauvegarde chiffrée',allowed&&[...pass.value].length>=12&&pass.value===repeat.value?prepare:null)}
pass.oninput=repeat.oninput=ready;
async function prepare(){
 if(busy)return;busy=true;active=true;const secret=pass.value;pass.value=repeat.value='';pass.disabled=repeat.disabled=true;
 action('Interrompre',()=>{active=false;action('Interruption demandée',null)});out.textContent='Préparation en cours…';
 const opts={active:()=>active,progress:p=>{info.textContent='Vérification : '+p}};
 try{
  const plain=await build(opts);if(!active)throw Error('INTERRUPTED');
  info.textContent='Chiffrement local…';const cipher=await seal(plain,secret,{active:()=>active,progress:(a,b)=>{info.textContent='Chiffrement : '+Math.floor(a/b*100)+' %'}});
  info.textContent='Contrôle du fichier chiffré…';const check=await unseal(cipher,secret,{active:()=>active});
  if(await fingerprint(check,()=>active)!==await fingerprint(plain,()=>active))throw Error('INTEGRITY');
  out.textContent='R22Q · EXPORT-PRET · NON-ACTIVE';info.textContent='Télécharge le fichier unique et conserve ta phrase secrète.';
  action('Télécharger le complément privé',()=>{const u=URL.createObjectURL(cipher),a=document.createElement('a');a.href=u;a.download='CycloCoach-ressources-PRIVE.ccsupplement';a.click();setTimeout(()=>URL.revokeObjectURL(u),60000);info.textContent='Téléchargement demandé. Conserve le fichier et ouvre la page d’import.';action('Télécharger à nouveau',()=>{const v=URL.createObjectURL(cipher),a=document.createElement('a');a.href=v;a.download='CycloCoach-ressources-PRIVE.ccsupplement';a.click();setTimeout(()=>URL.revokeObjectURL(v),60000)})});
 }catch(e){out.textContent='R22Q · '+(['SIZE','SCOPE','MATCH','CHANGED','INTERRUPTED'].includes(e?.message)?e.message:'REVIEW')+' · NON-ACTIVE';info.textContent='Aucune donnée modifiée. Si nécessaire, recharge la page.';action('Copier le résultat',()=>navigator.clipboard.writeText(out.textContent))}
}
if(!allowed){out.textContent='Adresse non autorisée.';pass.disabled=repeat.disabled=true}ready();
