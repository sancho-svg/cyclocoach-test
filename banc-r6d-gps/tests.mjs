import {GpsRollingBridge} from './gps-bridge.mjs';
import {createVoiceCoordinator} from '../banc-r6b-voix/coordinator.mjs';
import {runTests as prior} from '../banc-r6b-voix/tests.mjs';
const WALL=1800000000000;
function position(t,{age=0,speed=5,accuracy=5,lat=49,lon=0.2+t*0.00000006,shift=0}={}){return {timestamp:WALL+t+shift-age,coords:{latitude:lat,longitude:lon,accuracy,speed,altitude:100,altitudeAccuracy:5}};}
function fixture(){
 const b=new GpsRollingBridge(),c=createVoiceCoordinator({mode:'simulation',eligible:()=>false,targetKey:()=>null,correction:()=>null});
 let s={mode:'simulation',epoch:c.start(),t:0,localAudioReady:true,voiceMode:'actif',functions:{hydration:true,navigation:true},navigationHold:false};
 function tick(t){s={...s,t:t/1000,...b.view(t)};c.tick(s);}
 function at(t,o={}){const accepted=b.ingest(position(t,o),WALL+t+(o.shift??0),t);tick(t);return accepted;}
 function roll(a,z,o={}){for(let t=a;t<=z;t+=1000)at(t,o)}
 return {b,c,tick,at,roll,transition:(t,p)=>{b.transition(t,p);tick(t)},error:t=>{b.error(t);tick(t)},take:()=>c.take(s),finish:m=>c.finish(m,'ended',s),stop:t=>{b.stop(t);tick(t);c.stop(s)},get ms(){return c.status.rolling.rollingMs}};
}
export function runTests(){
 const checks=prior().checks.map(x=>({...x,name:'R6B témoin — '+x.name}));
 const check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 check('Première position : pas de mouvement qualifié',()=>{let x=fixture();x.at(0);return x.b.view(0).rollingEvidence.kind==='unknown'&&x.ms===0});
 check('Deux positions récentes : mouvement qualifié',()=>{let x=fixture();x.at(0);x.at(1000);return x.b.view(1000).rollingEvidence.kind==='moving'&&x.ms===0});
 check('Déclenchement après 600 secondes effectivement qualifiées',()=>{let x=fixture();x.roll(0,600000);if(x.take())return false;x.at(601000);return x.ms===600000&&x.take()?.type==='hydratation'});
 check('Lecture acquittée : pas de doublon',()=>{let x=fixture();x.roll(0,601000);let m=x.take();return !!m&&x.finish(m)?.completed&&!x.take()});
 check('Arrêt GPS : aucune seconde ajoutée',()=>{let x=fixture();x.roll(0,10000);const m=x.ms;x.roll(11000,20000,{speed:0,lon:0.2006});return x.ms===m&&x.b.view(20000).rollingEvidence.kind==='still'});
 check('Vitesse native absente : pas de roulage inventé',()=>{let x=fixture();x.roll(0,20000,{speed:null});return x.ms===0&&x.b.view(20000).rollingEvidence.kind==='unknown'});
 check('Vitesse inférieure à 5,4 km/h : état incertain',()=>{let x=fixture();x.roll(0,20000,{speed:1});return x.ms===0&&x.b.view(20000).rollingEvidence.kind==='unknown'});
 check('Précision insuffisante : pas de roulage qualifié',()=>{let x=fixture();x.roll(0,20000,{accuracy:20});return x.ms===0});
 check('Précision supérieure à 30 m : rejet',()=>{let x=fixture();return !x.at(0,{accuracy:31})&&!x.b.view(0).gpsOK});
 check('Position future : rejet',()=>{let x=fixture();return !x.at(0,{age:-1})&&!x.b.view(0).gpsOK});
 check('Retard supérieur à 2 s : rejet',()=>{let x=fixture();return !x.at(3000,{age:2001})&&!x.b.view(3000).gpsOK});
 check('Horodatage capturé et non instant de réception',()=>{let x=fixture();x.at(2000,{age:1000});x.at(3000,{age:1000});x.at(4000,{age:1500});return x.b.view(4000).rollingEvidence.timeMs===2500&&x.ms===500});
 check('Même capture reçue deux fois : rejet',()=>{let x=fixture();x.at(1000);x.at(2000);return !x.at(3000,{age:1000})&&!x.b.view(3000).gpsOK});
 check('Même réception : rejet',()=>{let x=fixture();x.at(1000);return !x.at(1000)&&!x.b.view(1000).gpsOK});
 check('Lecture répétée de la même preuve : aucune durée supplémentaire',()=>{let x=fixture();x.roll(0,10000);const m=x.ms;for(let t=10100;t<=11000;t+=100)x.tick(t);return x.ms===m});
 check('Perte de signal : reprise sans pont',()=>{let x=fixture();x.roll(0,10000);const m=x.ms;x.tick(15000);x.at(16000);x.at(17000);return x.ms===m&&x.b.view(17000).rollingEvidence.kind==='moving'});
 check('Saut de position : rejet et reprise sans pont',()=>{let x=fixture();x.roll(0,10000);const m=x.ms;const ok=x.at(11000,{lat:50});x.at(12000);x.at(13000);return !ok&&x.ms===m});
 check('Erreur GPS explicite : aucune durée ajoutée',()=>{let x=fixture();x.roll(0,10000);const m=x.ms;x.error(10500);x.at(11000);x.at(12000);return x.ms===m});
 check('Pause : mesures ignorées et reprise avec preuves neuves',()=>{let x=fixture();x.roll(0,10000);const m=x.ms;x.transition(10500,true);x.roll(11000,20000);x.transition(20500,false);if(x.at(21000,{age:1000}))return false;x.at(22000);x.at(23000);return x.ms===m});
 check('Changement horloge système : rupture conservatrice',()=>{let x=fixture();x.roll(0,10000);const m=x.ms;const ok=x.at(11000,{shift:2000});x.at(12000,{shift:2000});x.at(13000,{shift:2000});return !ok&&x.ms===m});
 check('Horloge monotone rétrograde : rejet',()=>{let x=fixture();x.roll(0,10000);const m=x.ms;const ok=x.b.ingest(position(9000),WALL+9000,9000);x.tick(11000);return !ok&&x.ms===m&&!x.b.view(11000).gpsOK});
 check('Rappel différé quand dernière preuve devient périmée',()=>{let x=fixture();x.roll(0,601000);x.tick(606000);if(x.take())return false;x.at(607000);x.at(608000);return x.take()?.type==='hydratation'});
 check('Fin de séance : aucune nouvelle preuve ni rappel',()=>{let x=fixture();x.roll(0,601000);x.stop(602000);return !x.b.ingest(position(603000),WALL+603000,603000)&&!x.take()});
 return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length};
}
