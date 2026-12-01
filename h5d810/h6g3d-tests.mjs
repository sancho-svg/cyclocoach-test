import {score,examples} from './h6g3d-score.mjs';
export function runTests(){
 const b=examples()[0].input,c=examples()[1].input,r=examples()[2].input;
 const cases=[
 ['Endurance conforme',b,10],['Cadence conforme',c,10],['Récupération facile',r,10],
 ['Excès FC moitié',examples()[3].input,7],['Durée +30 %',examples()[4].input,7.33],['Objectif non confirmé',examples()[5].input,null],
 ['Sans association',{...b,associated:false},null],['Durée invalide',{...b,actualSeconds:0},null],
 ['Phases absentes',{...b,phases:[]},null],['Couverture FC 79 %',{...b,phases:[{seconds:5400,inRange:4266,below:0,above:0}]},null],
 ['Couverture FC 80 %',{...b,phases:[{seconds:5400,inRange:4320,below:0,above:0}]},10],
 ['FC incohérente',{...b,phases:[{seconds:5400,inRange:5500,below:0,above:0}]},null],
 ['Cadence absente',{...c,cadence:null},null],['Grille différente',{...c,cadence:{...c.cadence,prescribedGrid:false}},null],
 ['Cadence 50 %',{...c,cadence:{...c.cadence,targetSeconds:300}},9],
 ['Cadence trop brève',{...c,cadence:{prescribedGrid:true,eligibleSeconds:100,validSeconds:100,targetSeconds:100}},null],
 ['Phases incomplètes',{...b,phases:[{seconds:3000,inRange:3000,below:0,above:0}]},null],
 ['Repos hors barème',{...b,type:'repos'},null],['Vitesse et VAM sans bonus',{...b,speed:50,vam:2000},10],
 ['Dénivelé et distance sans bonus',{...b,gain:2000,km:150},10]
 ];
 const details=cases.map(([nom,input,attendu])=>{const obtenu=score(input).score;return {nom,attendu,obtenu,ok:obtenu===attendu}});
 return {version:'H6-G3D1',tests:details.length,reussis:details.filter(x=>x.ok).length,echecs:details.filter(x=>!x.ok).length,details,donnees:'synthétiques en mémoire',ecrituresFIT:0,ecrituresSuivi:0};
}
