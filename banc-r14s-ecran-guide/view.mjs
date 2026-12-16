// View only: no map or sensor element is changed or recreated.
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
export function guidedScene(f){
 const t=f?.target;
 const valid=f?.simulation===true&&f.state==='active'&&typeof f.phase==='string'&&f.phase.length<=40&&t&&['heart','cadence'].includes(t.metric)&&Array.isArray(t.range)&&t.range.length===2&&t.range.every(x=>int(x,t.metric==='heart'?35:15,220))&&t.range[0]<=t.range[1]&&int(f.remainingS,0,21600);
 return valid?{active:true,phase:f.phase,target:t.range[0]===t.range[1]?String(t.range[0]):t.range.join('–'),unit:t.metric==='heart'?'bpm · cible':'tr/min · cible',remaining:Math.floor(f.remainingS/60)+':'+String(f.remainingS%60).padStart(2,'0'),status:'Phase en cours'}:{active:false,phase:'Entraînement guidé',target:'—',unit:'Cible suspendue',remaining:'—',status:f?.state==='completed'?'Séance guidée terminée':f?.state==='interrupted'?'Exercice interrompu':f?.state==='paused'?'Exercice en pause':'Consignes suspendues'};
}
export function paintGuided(document,frame){
 const s=guidedScene(frame),$=id=>document.getElementById(id);
 $('guidedPanel').dataset.active=String(s.active);
 for(const [id,k] of [['guidedPhase','phase'],['guidedTarget','target'],['guidedUnit','unit'],['guidedRemaining','remaining'],['guidedStatus','status']])$(id).textContent=s[k];
 return s;
}
