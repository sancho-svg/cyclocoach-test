// H6-G3D1 — proposition de barème, sans accès aux données ni stockage.
const finite=Number.isFinite, positive=x=>finite(x)&&x>0;
const nonnegative=x=>finite(x)&&x>=0;
const clamp=x=>Math.max(0,Math.min(1,x));
const round=x=>Math.round(x*100)/100;
export const weights={endurance:{hr:6,duration:4,cadence:0},'récupération':{hr:7,duration:3,cadence:0},cadence:{hr:5,duration:3,cadence:2}};
export function score(input){
 const missing=reason=>({score:null,reason,components:[]});
 if(!input||input.confirmed!==true||input.associated!==true)return missing('Prescription applicable non confirmée et associée.');
 const w=Object.hasOwn(weights,input.type)?weights[input.type]:null;
 if(!w)return missing('Objectif hors barème pilote.');
 if(!positive(input.plannedSeconds)||!positive(input.actualSeconds))return missing('Durées manquantes ou invalides.');
 if(!Array.isArray(input.phases)||!input.phases.length)return missing('Mesures cardiaques par phase indisponibles.');
 let total=0,valid=0,credit=0;
 for(const p of input.phases){
  if(!positive(p.seconds)||![p.inRange,p.below,p.above].every(nonnegative)||p.inRange+p.below+p.above>p.seconds+0.000001)return missing('Mesures cardiaques incohérentes.');
  const v=p.inRange+p.below+p.above;
  if(v/p.seconds<.8)return missing('Couverture cardiaque inférieure à 80 % dans une phase.');
  total+=p.seconds;valid+=v;credit+=p.inRange+p.below*(input.type==='récupération'?1:.5);
 }
 if(Math.abs(total-input.actualSeconds)>1)return missing('La couverture des phases ne correspond pas à la durée mobile.');
 const delta=Math.abs(input.actualSeconds/input.plannedSeconds-1);
 const duration=w.duration*clamp(1-Math.max(0,delta-.10)/.30);
 const components=[{label:'Maîtrise cardiaque par phase',value:round(w.hr*credit/valid),max:w.hr},{label:'Respect de la durée',value:round(duration),max:w.duration}];
 if(w.cadence){
  const c=input.cadence;
  if(!c||c.prescribedGrid!==true||!positive(c.eligibleSeconds)||!nonnegative(c.validSeconds)||!nonnegative(c.targetSeconds)||c.targetSeconds>c.validSeconds||c.validSeconds>c.eligibleSeconds||c.eligibleSeconds>input.actualSeconds||c.validSeconds<120||c.validSeconds/c.eligibleSeconds<.8)return missing('Cadence de travail selon la prescription insuffisamment documentée.');
  components.push({label:'Cadence dans la cible pendant le travail documenté',value:round(w.cadence*c.targetSeconds/c.validSeconds),max:w.cadence});
 }
 return {score:round(components.reduce((a,b)=>a+b.value,0)),reason:null,components};
}
export function examples(){
 const make=(type,actual=5400)=>({type,confirmed:true,associated:true,plannedSeconds:5400,actualSeconds:actual,phases:[{seconds:actual,inRange:actual,below:0,above:0}],cadence:{prescribedGrid:true,eligibleSeconds:600,validSeconds:600,targetSeconds:600}});
 return [
 {label:'Endurance conforme',input:make('endurance')},
 {label:'Cadence conforme',input:make('cadence')},
 {label:'Récupération facile',input:{...make('récupération'),phases:[{seconds:5400,inRange:0,below:5400,above:0}]}},
 {label:'Endurance : moitié du temps au-dessus de la cible',input:{...make('endurance'),phases:[{seconds:5400,inRange:2700,below:0,above:2700}]}},
 {label:'Endurance : 30 % de durée supplémentaire',input:make('endurance',7020)},
 {label:'Séance du 1er décembre : objectif historique non confirmé',input:{...make('endurance'),confirmed:false,associated:false}}
 ];
}
