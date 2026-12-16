import {createGuidedRehearsal} from './rehearsal.mjs';
import {fixture} from '../banc-r14o-protocoles-guides/tests.mjs';
import {paintGuided} from './view.mjs';
const $=id=>document.getElementById(id);
let engine,input,t,index;
const stages=['Échauffement','Travail','Carrefour : consigne suspendue','Reprise','Capteur indisponible','Pause','Reprise','Arrêt'];
function reset(){input=fixture('effort-recovery','road');engine=createGuidedRehearsal(input);t=0;index=0;engine.start(t);draw(step());}
function step(over={},nav={}){t+=1000;return engine.step(t,{sessionId:input.sessionId,routeRevision:input.routeRevision,profileRevision:input.profile.revision,motionQualified:true,environmentQualified:true,roadExerciseClear:true,healthWarning:false,heart:{value:105,qualified:true,at:t},cadence:{value:88,qualified:true,at:t},...over},{routeRevision:input.routeRevision,qualified:true,gpsOK:true,at:t,hold:false,rollingEvidence:{kind:'moving',timeMs:t},...nav});}
function draw(f){paintGuided(document,f);$('stage').textContent=stages[index];$('next').disabled=index===stages.length-1;$('status').textContent='Simulation uniquement — aucun son ni capteur réel.';}
$('next').onclick=()=>{if(index>=stages.length-1)return;index++;let f;if(index===1){for(let i=0;i<301;i++)f=step();}else if(index===2)f=step({}, {hold:true});else if(index===3)f=step();else if(index===4)f=step({heart:null});else if(index===5)f=engine.pause(t);else if(index===6){engine.resume(t);f=step()}else f=engine.end(t);draw(f)};
$('reset').onclick=reset;reset();
