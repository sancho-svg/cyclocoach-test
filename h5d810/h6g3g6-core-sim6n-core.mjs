// Banc indépendant, entrées exclusivement fictives. Aucun accès aux API matérielles.
export const GRID=Object.freeze([{max:2,minCad:93,maxCad:96},{max:Infinity,minCad:89,maxCad:91}]);
export const HYDRATION='Attention, hydratation.';
export function targetKey(target){return Array.isArray(target)&&target.length===2&&target.every(x=>Number.isInteger(x)&&x>0&&x<=220)&&target[0]<=target[1]?target.join(':'):null;}
export function correction(target,cadence){if(!targetKey(target)||!Number.isFinite(cadence)||cadence<=0)return null;return cadence<target[0]?`Attention, fréquence de pédalage minimale ${target[0]}.`:cadence>target[1]?`Attention, fréquence de pédalage maximale ${target[1]}.`:null;}
export const initial=()=>({t:0,gps:null,heart:{linked:false},cad:{linked:false},points:[],nextDrink:600,pendingDrink:false,lastCorrection:-Infinity,offSince:null,nav:[],history:[],last:null});
const finite=Number.isFinite;
const fresh=(x,t,age)=>x&&finite(x.at)&&t-x.at>=0&&t-x.at<=age;
function sensor(s,input,t,min,max){if(input===undefined)return s;if(!input.linked)return {linked:false};if(!finite(input.value)||input.value<min||input.value>max)return {linked:true,value:null,at:null};return {linked:true,value:input.value,at:t};}
export function step(prev,f,grid=GRID){
 if(!finite(f.t)||f.t<=prev.t)throw Error('Temps fictif non croissant');
 const s={...prev,t:f.t,points:[...prev.points],nav:[...prev.nav],history:[...prev.history]};
 s.heart=sensor(prev.heart,f.heart,s.t,25,240);s.cad=sensor(prev.cad,f.cad,s.t,0,220);
 const heart=s.heart.linked&&fresh(s.heart,s.t,5)?s.heart.value:null;
 const cadence=s.cad.linked&&fresh(s.cad,s.t,3)?s.cad.value:null;
 if(f.gps!==undefined){const g=f.gps;const valid=g&&finite(g.d)&&g.d>=0&&finite(g.z)&&finite(g.speed)&&g.speed>=0&&finite(g.acc)&&g.acc<=15&&g.acc>=0&&finite(g.vacc)&&g.vacc<=5&&g.vacc>=0;
  if(!valid){s.gps=null;s.points=[];}else{const p={...g,at:s.t};const last=s.points.at(-1);if(last&&(p.d<last.d||p.at-last.at>5||p.d-last.d>60))s.points=[];s.gps=p;if(!s.points.length||p.d>s.points.at(-1).d)s.points.push(p);s.points=s.points.filter(x=>p.d-x.d<=80&&p.at-x.at<=120);}}
 const gpsOK=fresh(s.gps,s.t,5);if(!gpsOK){s.points=[];s.gps=null;}
 const speed=gpsOK?s.gps.speed:null;let slope=null;
 if(gpsOK&&speed>=2&&s.points.length>=2){const p=s.points.at(-1);const q=[...s.points].reverse().find(x=>p.d-x.d>=40);if(q&&p.d-q.d<=80)slope=100*(p.z-q.z)/(p.d-q.d);if(slope!==null&&Math.abs(slope)>25)slope=null;}
 const band=slope!==null&&slope>=-1?grid.find(b=>slope<=b.max):null;
 const proposed=band?[band.minCad,band.maxCad]:null;
 const target=targetKey(proposed)?proposed:null;
 let motion='Indéterminé';if(gpsOK){if(speed<1)motion='Arrêt probable';else if(speed>=2&&cadence!==null)motion=cadence>0?'Pédalage':'Roue libre probable';else if(speed>=2)motion='Déplacement, cadence inconnue';}
 if(s.t>=s.nextDrink){s.pendingDrink=true;s.nextDrink=(Math.floor(s.t/600)+1)*600;}
 if(f.nav&&gpsOK)s.nav.push({text:String(f.nav),at:s.t});s.nav=s.nav.filter(x=>gpsOK&&s.t-x.at<=10).slice(-5);
 const direction=motion==='Pédalage'&&target?correction(target,cadence):null;
 if(!direction||s.t-prev.t>3||prev.last?.direction!==direction||targetKey(prev.last?.target)!==targetKey(target))s.offSince=direction?s.t:null;else if(s.offSince===null)s.offSince=s.t;
 let message=null,type=null;if(s.nav.length){message=s.nav.shift().text;type='navigation';}else if(s.pendingDrink){message=HYDRATION;type='hydratation';s.pendingDrink=false;}else if(direction&&s.t-s.offSince>=8&&s.t-s.lastCorrection>=60){message=direction;type='cadence';s.lastCorrection=s.t;}
 s.last={t:s.t,gpsOK,speed,slope,target,heart,cadence,heartLinked:s.heart.linked,cadLinked:s.cad.linked,motion,direction,message,type};
 s.history.push(s.last);return s;
}
const sample=(t,grade=5,cad=90,extra={})=>({t,gps:{d:t*5,z:100+t*5*grade/100,speed:18,acc:3,vacc:1},heart:{linked:true,value:136},cad:{linked:true,value:cad},...extra});
const seq=(n,grade=5,cad=90)=>Array.from({length:n},(_,i)=>sample(i+1,grade,cad));
const run=(frames,grid)=>frames.reduce((s,f)=>step(s,f,grid),initial());
export const scenarios=[
 {name:'Plat puis montée (5 %)',frames:[...seq(15,0,94),...Array.from({length:20},(_,i)=>({...sample(i+16,5,90),gps:{...sample(i+16,5,90).gps,z:100+(i+1)*.25}}))]},
 {name:'Roue libre, arrêt, cadence indisponible',frames:[...seq(12),sample(13,5,0),sample(14,5,0,{gps:{...sample(14).gps,speed:0}}),sample(15,5,90,{cad:{linked:false}})]},
 {name:'Perte GPS et retour',frames:[...seq(12),sample(13,5,70,{gps:null}),...Array.from({length:12},(_,i)=>sample(i+14,5,90))]},
 {name:'Cadence trop basse, puis correcte',frames:[...seq(30,5,75),...Array.from({length:5},(_,i)=>sample(31+i,5,90))]},
 {name:'Priorité navigation puis hydratation',frames:[...Array.from({length:16},(_,i)=>sample(584+i,5,75)),sample(600,5,75,{nav:'Tourner à droite (fictif)'}),sample(601,5,75),sample(602,5,75)]},
 {name:'Plat : cadence basse puis correcte',frames:[...seq(25,0,85),...Array.from({length:5},(_,i)=>sample(26+i,0,94))]},
 {name:'Plat : cadence haute puis correcte',frames:[...seq(25,0,105),...Array.from({length:5},(_,i)=>sample(26+i,0,94))]},
 {name:'Montée : cadence haute puis correcte',frames:[...seq(25,5,105),...Array.from({length:5},(_,i)=>sample(26+i,5,90))]}
];
export function tests(){const cases=[
 ['Pente inconnue au départ',()=>run(seq(1)).last.slope===null],
 ['Plat : cadence 93–96',()=>String(run(seq(12,0)).last.target)==='93,96'],
 ['Montée 5 % : cadence 89–91',()=>Math.abs(run(seq(12)).last.slope-5)<1e-8&&String(run(seq(12)).last.target)==='89,91'],
 ['Pente 2 % incluse dans cible plat',()=>String(run(seq(12,2)).last.target)==='93,96'],
 ['Descente : aucune cible corrective',()=>run(seq(12,-5)).last.target===null],
 ['GPS imprécis rejeté',()=>run([...seq(12),sample(13,5,90,{gps:{...sample(13).gps,acc:40}})]).last.slope===null],
 ['Altitude imprécise rejetée',()=>run([...seq(12),sample(13,5,90,{gps:{...sample(13).gps,vacc:30}})]).last.slope===null],
 ['GPS perdu : aucune correction',()=>{let x=run([...seq(12,5,70),sample(13,5,70,{gps:null})]);return !x.last.gpsOK&&x.last.target===null&&x.last.type!=='cadence';}],
 ['GPS périmé : pente effacée',()=>run([...seq(12),{t:19}]).last.slope===null],
 ['Retour GPS : reconstruction de la pente',()=>{let x=run([...seq(12),sample(13,5,90,{gps:null}),sample(14)]);return x.last.slope===null&&run([...seq(12),sample(13,5,90,{gps:null}),...Array.from({length:12},(_,i)=>sample(i+14))]).last.slope!==null;}],
 ['Arrêt probable : pas de correction',()=>run([...seq(12),sample(13,5,70,{gps:{...sample(13).gps,speed:0}})]).last.motion==='Arrêt probable'],
 ['Roue libre probable : zéro explicite',()=>run([...seq(12),sample(13,5,0)]).last.motion==='Roue libre probable'],
 ['Cadence absente ≠ zéro',()=>{let x=run([...seq(12),sample(13,5,90,{cad:{linked:true,value:null}})]);return x.last.cadence===null&&x.last.cadLinked&&x.last.motion==='Déplacement, cadence inconnue';}],
 ['Cadence périmée sans rupture de liaison',()=>{let x=run([...seq(12),{t:16,gps:sample(16).gps}]);return x.last.cadence===null&&x.last.cadLinked;}],
 ['Perte Bluetooth cadence distincte',()=>{let x=run([...seq(12),sample(13,5,90,{cad:{linked:false}})]);return !x.last.cadLinked&&x.last.cadence===null&&x.last.type!=='cadence';}],
 ['FC périmée sans annonce FC',()=>{let x=run([...seq(12),{t:18,gps:sample(18).gps,cad:{linked:true,value:90}}]);return x.last.heart===null&&x.last.heartLinked&&x.last.type!=='heart';}],
 ['Correction seulement après 8 s persistantes',()=>{let h=run(seq(30,5,70)).history;let first=h.find(x=>x.type==='cadence');return first&&first.t===17;}],
 ['Anti-répétition : 60 s au moins',()=>{let h=run(seq(100,5,70)).history.filter(x=>x.type==='cadence');return h.length===2&&h[1].t-h[0].t>=60;}],
 ['Hydratation à 10 min, une seule annonce',()=>{let x=run([{t:599},{t:600},{t:601}]);return x.history.filter(y=>y.type==='hydratation').length===1&&x.history[1].type==='hydratation';}],
 ['Navigation prioritaire, hydratation reportée',()=>{let x=run([sample(600,5,90,{nav:'Tourner'}),sample(601)]);return x.history[0].type==='navigation'&&x.history[1].type==='hydratation';}],
 ['Hydratation prioritaire sur cadence',()=>{let frames=Array.from({length:18},(_,i)=>sample(584+i,5,70));let x=run(frames);return x.history.find(y=>y.t===600).type==='hydratation'&&x.history.find(y=>y.t===601).type==='cadence';}],
 ['Trois priorités simultanées : navigation, hydratation, cadence',()=>{let x=run(scenarios[4].frames);return x.history.slice(-3).map(y=>y.type).join(',')==='navigation,hydratation,cadence';}],
 ['Prescription alternative injectable',()=>String(run(seq(12),[{max:Infinity,minCad:80,maxCad:84}]).last.target)==='80,84'],
 ['Pas de correction sur écart discontinu',()=>!run([...seq(12,5,70),sample(30,5,70)]).history.some(x=>x.type==='cadence')],
 ['Temps fictif non croissant refusé',()=>{try{run([{t:1},{t:1}]);return false;}catch{return true;}}]
 ];return cases.map(([name,fn])=>{try{return {name,ok:!!fn()};}catch(e){return {name,ok:false,error:String(e)};}});}

export function wordingTests(){const low='Attention, fréquence de pédalage minimale ',high='Attention, fréquence de pédalage maximale ',end='.';const first=(frames,grid)=>run(frames,grid).history.find(x=>x.type==='cadence');const cases=[
 ['SIM2.2 — Hydratation : texte exact',()=>run([{t:600}]).last.message==='Attention, hydratation.'],
 ['SIM2.2 — Plat : borne basse 93',()=>first(seq(30,0,85)).message===low+93+end],
 ['SIM2.2 — Plat : borne haute 96',()=>first(seq(30,0,105)).message===high+96+end],
 ['SIM2.2 — Montée : borne basse 89',()=>first(seq(30,5,75)).message===low+89+end],
 ['SIM2.2 — Montée : borne haute 91',()=>first(seq(30,5,105)).message===high+91+end],
 ['SIM2.2 — Prescription alternative : minimum 81',()=>first(seq(30,5,75),[{max:Infinity,minCad:81,maxCad:85}]).message===low+81+end],
 ['SIM2.2 — Prescription alternative : maximum 85',()=>first(seq(30,5,100),[{max:Infinity,minCad:81,maxCad:85}]).message===high+85+end],
 ['SIM2.2 — Bornes incluses, zéro ou absence : silence',()=>[93,94,96,0,null].every(c=>correction([93,96],c)===null)],
 ['SIM2.2 — Prescription invalide : aucune cible ni correction',()=>{let x=run(seq(30,5,75),[{max:Infinity,minCad:95,maxCad:80}]);return x.last.target===null&&!x.history.some(y=>y.type==='cadence');}],
 ['SIM2.2 — Changement de borne opposée réinitialise persistance',()=>{let s=run(seq(16,5,75));s=step(s,sample(17,5,75),[{max:Infinity,minCad:89,maxCad:94}]);if(s.last.type==='cadence')return false;for(let t=18;t<=25;t++)s=step(s,sample(t,5,75),[{max:Infinity,minCad:89,maxCad:94}]);return s.last.type==='cadence'&&s.last.message===low+89+end;}],
 ['SIM2.2 — Écart haut corrigé : un seul message',()=>run(scenarios[6].frames).history.filter(x=>x.type==='cadence').length===1],
 ['SIM2.2 — Perte GPS et cadence excessive : silence',()=>run([...seq(16,5,105),sample(17,5,105,{gps:null})]).last.type!=='cadence']
 ];return cases.map(([name,fn])=>{try{return {name,ok:!!fn()};}catch(e){return {name,ok:false,error:String(e)};}});}

export function shortTests(){const cases=[['SIM2.2 — Formulation courte minimale exacte',()=>correction([93,96],85)==='Attention, fréquence de pédalage minimale 93.'],['SIM2.2 — Formulation courte maximale exacte',()=>correction([93,96],105)==='Attention, fréquence de pédalage maximale 96.'],['SIM2.2 — Nombres dynamiques sans unité vocale',()=>correction([81,85],70)==='Attention, fréquence de pédalage minimale 81.'&&correction([81,85],100)==='Attention, fréquence de pédalage maximale 85.']];return cases.map(([name,fn])=>({name,ok:!!fn()}));}
