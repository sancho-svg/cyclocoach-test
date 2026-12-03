import {PriorityPilot} from './h6g3g6c53-priority.mjs';
const eq=(a,b)=>{if(!Object.is(a,b))throw Error(`${a} != ${b}`);};
const setup=()=>{const jobs=[];let cancels=0;const p=new PriorityPilot({transport:{speak(text,ok,fail){jobs.push({text,ok,fail});},cancel(){cancels++;}}});p.start();return {p,jobs,last:()=>jobs.at(-1),cancels:()=>cancels};};
const advice={direction:'easier',source:'simulation'};
const cases=[
 ['Aucun rappel avant 600 s',()=>{const {p,jobs}=setup();p.roll(599);eq(jobs.length,0);eq(p.nextWater,600);}],
 ['Hydratation à 600 s',()=>{const {p,last}=setup();p.roll(600);eq(last().text,'Hydratation.');eq(p.pending.length,1);}],
 ['Pause exclue du temps roulé',()=>{const {p,jobs}=setup();p.roll(300);p.pause(300);eq(p.activeSec,300);eq(p.pauseSec,300);eq(jobs.length,0);}],
 ['Fin audio seule consomme le rappel',()=>{const {p,last}=setup();p.roll(600);eq(p.pending.length,1);last().ok();eq(p.pending.length,0);eq(p.nextWater,1200);}],
 ['GPS interrompt hydratation',()=>{const {p,last,cancels}=setup();p.roll(600);p.roadEvent('right');eq(cancels(),1);eq(last().text,'Simulation. Tournez à droite.');eq(p.pending.length,1);}],
 ['Ancien callback ignoré après interruption',()=>{const {p,last}=setup();p.roll(600);const old=last();p.roadEvent('right');old.ok();eq(p.pending.length,1);eq(p.active.kind,'road');}],
 ['Hydratation reste en attente après GPS',()=>{const {p,last,jobs}=setup();p.roll(600);p.roadEvent('right');last().ok();eq(jobs.length,2);eq(p.pending.length,1);eq(p.active,null);}],
 ['Hydratation reprise après dégagement GPS',()=>{const {p,last}=setup();p.roll(600);p.roadEvent('right');last().ok();p.clearRoad();eq(last().text,'Hydratation.');last().ok();eq(p.pending.length,0);}],
 ['Pas de répétition après succès',()=>{const {p,last,jobs}=setup();p.roll(600);last().ok();p.tick();p.roll(1);eq(jobs.length,1);}],
 ['Cadence simulée autorisée en zone dégagée',()=>{const {p,last}=setup();eq(p.cadence(advice),true);eq(last().text,'Simulation. Rajoute une dent.');}],
 ['Mesure réelle refusée',()=>{const {p,jobs}=setup();eq(p.cadence({direction:'easier',source:'ble'}),false);eq(jobs.length,0);}],
 ['Fréquence cardiaque non annoncée',()=>{const {p,jobs}=setup();eq(p.cadence({direction:'heart',source:'simulation'}),false);p.roadEvent('heart');eq(jobs.length,0);}],
 ['GPS interrompt cadence',()=>{const {p,last,cancels}=setup();p.cadence(advice);p.roadEvent('left');eq(cancels(),1);eq(last().text,'Simulation. Tournez à gauche.');}],
 ['Cadence interrompue non rejouée',()=>{const {p,last,jobs}=setup();p.cadence(advice);p.roadEvent('left');last().ok();p.clearRoad();eq(jobs.length,2);}],
 ['Hydratation interrompt cadence',()=>{const {p,last,cancels}=setup();p.cadence(advice);p.roll(600);eq(cancels(),1);eq(last().text,'Hydratation.');}],
 ['Cadence refusée en zone GPS',()=>{const {p,last}=setup();p.roadEvent('right');last().ok();eq(p.cadence(advice),false);}],
 ['Cadence refusée pendant hydratation',()=>{const {p}=setup();p.roll(600);eq(p.cadence(advice),false);}],
 ['Cadence annulée à la perte de signal',()=>{const {p,cancels}=setup();p.cadence(advice);p.loss();eq(cancels(),1);eq(p.active,null);}],
 ['Cadence annulée pendant pause',()=>{const {p,cancels}=setup();p.cadence(advice);p.pause(300);eq(cancels(),1);eq(p.cadence(advice),false);}],
 ['Rappel interrompu pendant pause puis repris',()=>{const {p,last}=setup();p.roll(600);p.pause(300);eq(p.active,null);eq(p.pending.length,1);p.roll(1);eq(last().text,'Hydratation.');}],
 ['Échec vocal conserve hydratation',()=>{const {p,last,jobs}=setup();p.roll(600);last().fail();p.tick();eq(p.pending.length,1);eq(jobs.length,1);p.retry();eq(jobs.length,2);last().ok();eq(p.pending.length,0);}],
 ['Échec cadence non rejoué',()=>{const {p,last,jobs}=setup();p.cadence(advice);last().fail();p.retry();eq(jobs.length,1);}],
 ['Nouvelle direction remplace ancienne',()=>{const {p,last,cancels}=setup();p.roadEvent('right');p.roadEvent('left');eq(cancels(),1);eq(last().text,'Simulation. Tournez à gauche.');}],
 ['Recalcul ne réinitialise pas horloge',()=>{const {p,last}=setup();p.roll(300);p.roadEvent('off');last().ok();p.roadEvent('return');last().ok();p.roadEvent('join');last().ok();p.clearRoad();eq(p.activeSec,300);p.roll(300);eq(last().text,'Hydratation.');}],
 ['Deux échéances conservées',()=>{const {p,last}=setup();p.roadEvent('right');p.roll(600);p.roll(600);eq(p.pending.length,2);last().ok();p.clearRoad();last().ok();eq(p.pending.length,1);last().ok();eq(p.pending.length,0);}],
 ['Arrêt ignore callback ancien',()=>{const {p,last}=setup();p.roll(600);const old=last();p.stop();old.ok();eq(p.pending.length,1);eq(p.active,null);}],
 ['Redémarrage remet compteurs à zéro',()=>{const {p,last}=setup();p.roll(600);const old=last();p.start();old.ok();eq(p.activeSec,0);eq(p.pending.length,0);eq(p.nextWater,600);}],
 ['Refus temps négatif ou NaN',()=>{const {p}=setup();p.roll(-1);p.roll(NaN);p.pause(Infinity);eq(p.activeSec,0);eq(p.pauseSec,0);}],
 ['Cadence plus dure autorisée si avis simulé',()=>{const {p,last}=setup();p.cadence({direction:'harder',source:'simulation'});eq(last().text,'Simulation. Enlève une dent.');}],
 ['Échec transport synchrone préserve rappel',()=>{const p=new PriorityPilot({transport:{speak(){throw Error('test');},cancel(){}}});p.start();p.roll(600);eq(p.failed,true);eq(p.pending.length,1);}]
];
export function runPriorityTests(){return cases.map(([name,fn])=>{try{fn();return ['C53 · '+name,true];}catch(e){return ['C53 · '+name,false,e.message];}});}
