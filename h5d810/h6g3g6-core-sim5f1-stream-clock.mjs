// Aucune mesure de rattrapage : une décision par échéance, sans relecture des anciennes entrées.
export function tickDecision(last,now){if(!Number.isFinite(last)||!Number.isFinite(now)||now<last)return 'suspend';const delta=now-last;if(delta>=1800)return 'suspend';return delta>=1000?'sample':'wait';}
// Chaque changement de visibilité invalide les publications en vol, même après retour visible.
export function gate(){let epoch=0,visible=true;return {invalidate(next){visible=next===true;epoch++;},token:()=>epoch,allows:t=>visible&&t===epoch};}

// La sélection est une entrée locale, pas une transaction IndexedDB.
export function manualControls({available,action,phase,count=0,limit,queued=false,hasActivity=false,hasReport=false}){
 const stable=available&&!queued&&(!action||action==='sample'),idle=available&&!action&&!queued;
 return {cad:stable&&(!hasActivity||['active','paused','interrupted'].includes(phase)),start:idle&&!hasActivity,pause:stable&&phase==='active',resume:idle&&['paused','interrupted'].includes(phase)&&count<limit,finish:stable&&['active','paused','interrupted'].includes(phase),export:idle&&hasReport&&phase==='ended'};
}
