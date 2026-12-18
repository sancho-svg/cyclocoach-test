import {journal} from './journal-session.mjs';
import {fixtureAdapter,resetFixture} from './journal-fictif-idb.mjs';
const $=id=>document.getElementById(id),go=$('go'),day=86400000;
const demand=(v)=>{if(!v)throw Error('TEST')};
const action=(text,fn)=>{
 go.textContent=text;go.disabled=false;
 go.onclick=async()=>{go.disabled=true;go.textContent='Vérification…';try{await fn()}catch{fail()}};
};
function show(n,title,guide){$('step').textContent='Étape '+n+' sur 2';$('heading').textContent=title;$('guide').textContent=guide}
function result(line){
 $('code').textContent='R21N · SIM · '+line;
 action('Copier le résultat',async()=>{
  try{await navigator.clipboard.writeText($('code').textContent);go.textContent='Résultat copié'}
  catch{$('guide').textContent='Appui long sur la ligne de résultat pour la copier.';go.disabled=true}
 });
}
function fail(){show(2,'Contrôle interrompu','Transmets le résultat. Ne supprime pas les données de Chrome.');result('A-VERIFIER')}
async function init(){
 const a=fixtureAdapter(),j=journal(a),record=await a.read();
 if(record?.state?.phase==='rotating'){
  show(2,'Journal retrouvé','Vérifie que la tentative interrompue ne peut pas être réutilisée.');
  action('Vérifier la reprise',async()=>{
   const r=await j.recover(30*day+1);
   demand(r.action==='REVIEW'&&r.state.accessUntil===0&&r.state.refreshUntil===0);
   demand((await j.step({type:'OPEN',online:true},30*day+1)).action==='REVIEW');
   await resetFixture();
   show(2,'Test terminé','Journal fictif nettoyé. Aucune connexion et aucune donnée sportive modifiée.');
   result('REPRISE-OK · ANCIEN-ACCES-BLOQUE · EFFACE');
  });return;
 }
 show(1,'Prépare un renouvellement fictif','Le test enregistre une tentative fictive sans communiquer avec COROS.');
 action('Préparer le test',async()=>{
  await resetFixture();
  const c=await j.step({type:'CONNECT',optIn:true,isolated:true,protectedStore:true,online:true},0);
  demand(c.action==='LOGIN');
  demand((await j.step({type:'GRANTED',generation:c.state.generation,eu:true,scopeVerified:true,limitedToReads:true,committed:true,accessUntil:30*day,refreshUntil:180*day},0)).action==='READY');
  demand((await j.step({type:'OPEN',online:true},30*day)).action==='ROTATE');
  show(1,'Ferme Chrome maintenant','Ferme cet onglet puis Chrome. Rouvre Chrome et cette même adresse depuis notre conversation. Le journal fictif doit être retrouvé.');
  go.textContent='Fermer Chrome puis rouvrir';go.disabled=true;
 });
}
init().catch(fail);
