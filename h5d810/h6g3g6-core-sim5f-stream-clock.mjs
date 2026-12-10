// Aucune mesure de rattrapage : une décision par échéance, sans relecture des anciennes entrées.
export function tickDecision(last,now){if(!Number.isFinite(last)||!Number.isFinite(now)||now<last)return 'suspend';const delta=now-last;if(delta>=1800)return 'suspend';return delta>=1000?'sample':'wait';}
// Chaque changement de visibilité invalide les publications en vol, même après retour visible.
export function gate(){let epoch=0,visible=true;return {invalidate(next){visible=next===true;epoch++;},token:()=>epoch,allows:t=>visible&&t===epoch};}
