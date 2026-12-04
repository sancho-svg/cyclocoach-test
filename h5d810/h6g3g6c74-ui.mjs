import {createMatcher,fixAt,fixtures} from './h6g3g6c74-match.mjs';
// Les seules entrées sont les positions fictives ci-dessous. Aucune API de localisation.
const demos={
 straight:{route:'straight',steps:[[0,20,0,3,'Départ proche du tracé'],[4,60,3,3,'Progression'],[15,100,6,3,'Petit écart'],[30,130,9,3,'Incertitude'],[80,150,12,3,'Écart isolé'],[80,170,15,3,'Écart répété'],[80,190,18,3,'Écart persistant'],[0,200,21,3,'Retour proche']]},
 parallel:{route:'parallel',steps:[[9,80,0,3,'Entre les deux branches'],[0,85,3,20,'Précision dégradée'],[0,90,6,3,'Proche d’une branche']]},
 cross:{route:'cross',steps:[[0,0,0,3,'Croisement sans historique'],[-20,0,3,3,'Branche identifiable'],[0,0,4,3,'Croisement avec continuité'],[20,0,5,3,'Après le croisement']]},
 loss:{route:'straight',steps:[[0,20,0,3,'Signal initial'],[0,50,3,3,'Progression'],{loss:8},[0,90,9,31,'Position imprécise'],[0,100,12,3,'Nouvelle acquisition']]},
 broken:{route:'broken',steps:[[0,90,0,3,'Premier segment'],[0,150,3,3,'Intervalle non relié'],[0,240,6,3,'Second segment']]},
 jump:{route:'straight',steps:[[0,20,0,3,'Départ'],[0,180,1,3,'Saut de progression'],[0,185,4,3,'Nouvelle acquisition'],[0,170,5,3,'Recul plausible']]}
};
export function renderMatchSimulation(root){
 const $=key=>root.querySelector('[data-match="'+key+'"]'),fmt=x=>x==null?'—':x.toLocaleString('fr-FR',{maximumFractionDigits:1})+' m';
 let matcher=null,scenario=null,index=0;
 function display(s){$('status').textContent=s.status;$('distance').textContent=fmt(s.distance);$('progress').textContent=fmt(s.progress);$('remaining').textContent=fmt(s.remaining);$('part').textContent=s.part??'—';$('detail').textContent=`Branches candidates : ${s.candidates} · écarts successifs : ${s.offCount}`;}
 function reset(){matcher=null;scenario=null;index=0;$('step').textContent='Choisis un scénario fictif.';$('next').disabled=true;display({status:'Prêt. Simulation arrêtée.',distance:null,progress:null,remaining:null,part:null,candidates:0,offCount:0});}
 function start(){scenario=demos[$('scenario').value];if(!scenario)return reset();matcher=createMatcher(fixtures[scenario.route]);index=0;display(matcher.state());$('step').textContent=`Scénario chargé : ${scenario.steps.length} positions ou événements fictifs.`;$('next').disabled=false;}
 function next(){if(!matcher||index>=scenario.steps.length)return;const step=scenario.steps[index++];let s,label;if(Array.isArray(step)){const [x,y,t,a,l]=step,f=fixAt(x,y,t,a);s=matcher.push(f,f.timestamp);label=l;}else{s=matcher.tick(100000+1000*step.loss);label='Perte de signal fictive';}display(s);$('step').textContent=`${index}/${scenario.steps.length} — ${label}`;$('next').disabled=index>=scenario.steps.length;}
 $('start').addEventListener('click',start);$('next').addEventListener('click',next);$('reset').addEventListener('click',reset);$('scenario').addEventListener('change',reset);reset();return {reset};
}
