// Strip parameters before any other module is loaded. No external resources.
async function processReturn(){
 const query=location.search,fragment=location.hash;
 history.replaceState(null,'',location.pathname);
 if(window.top!==window.self||location.origin+location.pathname!=='https://sancho-svg.github.io/cyclocoach-test/coros-sync/retour.html')return 'ADRESSE';
 const {readReturn}=await import('./controle.mjs');
 return readReturn(sessionStorage,query,fragment);
}
const status=await processReturn().catch(()=>'SESSION');
const el=id=>document.getElementById(id);
el('heading').textContent=status==='REFUS'?'Refus reçu de COROS':'Retour à vérifier';
el('guide').textContent=status==='REFUS'?'Le refus était attendu. Colle seulement la ligne verte dans la conversation.':
 status==='RETOUR-IGNORE'?'Une réponse d’accès a été ignorée. Si tu as accepté par erreur, vérifie les autorisations dans COROS.':'Colle seulement la ligne verte. Ne transmets pas l’adresse de la page.';
const line='R21E · EU · '+status;
el('code').textContent=line;el('go').disabled=false;el('go').textContent='Copier le résultat';
el('after').textContent='Aucun identifiant dans ce résultat.';
el('go').onclick=async()=>{
 try{await navigator.clipboard.writeText(line);el('go').disabled=true;el('go').textContent='Résultat copié'}
 catch{el('after').textContent='Appui long sur la ligne verte pour la copier.'}
};
