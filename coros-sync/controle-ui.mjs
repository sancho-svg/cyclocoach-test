// Fallback for an older cached R21E document. No network, navigation or storage.
const el=id=>document.getElementById(id);
if(el('go')){el('go').disabled=true;el('go').onclick=null;el('go').textContent='Essai terminé'}
if(el('heading'))el('heading').textContent='Essai terminé';
if(el('guide'))el('guide').textContent='Tu peux fermer cet onglet. Aucune nouvelle demande.';
if(el('after'))el('after').textContent='La fermeture de cet essai ne modifie pas les autorisations dans COROS.';
