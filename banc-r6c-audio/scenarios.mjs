import {createVoiceCoordinator} from '../banc-r6b-voix/coordinator.mjs';
import {createPlayer} from '../a27-r1-antoine-p2/player.mjs';
export const names=['Priorité navigation, hydratation, cadence','Pause exclue puis rappel','Navigation interrompt puis reporte hydratation','Échec audio injecté puis nouvelle tentative','Mode silencieux sans rattrapage'];
export function fixture({library,port,visible=()=>true,makePlayer=createPlayer}={}){
 const c=createVoiceCoordinator({mode:'simulation',eligible:()=>true,targetKey:a=>a?.join(':'),correction:()=>null,regulationPolicy:(m,s)=>s.type===m.type&&s.direction===m.direction&&s.target?.join(':')===m.targetKey});
 let s={mode:'simulation',epoch:c.start(),t:0,suspended:false,localAudioReady:true,voiceMode:'actif',functions:{hydration:true,navigation:true,cadenceCorrection:true,gearCorrection:true},gpsOK:true,routeCertain:true,routeRevision:'r6c-fictif',cadenceConfirmed:true,gearContextOK:true,navigationHold:false,target:[93,96],cadence:80,direction:'basse',type:'cadence',message:'fixture'};
 const results=[];
 const player=makePlayer({library,port,visible,getStatus:()=>c.status,getCandidate:()=>null,take:()=>c.take(s),finish:(m,outcome)=>{const a=c.finish(m,outcome,s);if(a)results.push({type:m.type,text:m.text,outcome,completed:a.completed,t:s.t});return a;}});
 function patch(p){s={...s,...p};c.tick(s);player.poll();}
 function at(t,kind='moving'){patch({t,rollingEvidence:{timeMs:t*1000,kind}})}
 return {player,results,patch,at,roll:(a,b,kind='moving')=>{for(let t=a;t<=b;t++)at(t,kind)},nav:()=>{const ok=c.offer(s,{type:'navigation',action:'offRoute',eventId:'fictif',routeRevision:s.routeRevision});player.poll();return ok;},cad:()=>c.offer(s,{type:'cadence',text:s.message}),status:()=>c.status,stop:()=>{c.stop(s);player.poll();}};
}
export async function runCase(i,{library,port,visible,makePlayer,play,interrupt}){
 const x=fixture({library,port,visible,makePlayer});
 const check=(v,m)=>{if(!v)throw Error(m)};
 const launch=async()=>{check(visible(),'Interruption');check(x.player.pump(),'Lecture non déclenchée');await play(x);check(x.player.status().phase==='idle','Fin non attestée');};
 const equal=(expected)=>check(JSON.stringify(x.results.map(r=>[r.type,r.outcome,r.completed]))===JSON.stringify(expected),'Ordre ou acquittement incorrect');
 try{
  switch(i){
   case 0:x.roll(0,600);check(x.nav()&&x.cad(),'Offre refusée');await launch();await launch();await launch();equal([['navigation','ended',true],['hydratation','ended',true],['cadence','ended',true]]);break;
   case 1:x.roll(0,300);x.patch({suspended:true});x.roll(301,600);x.patch({suspended:false});x.roll(601,900);check(!x.player.pump(),'Rappel prématuré après pause');x.at(901);await launch();equal([['hydratation','ended',true]]);break;
   case 2:x.roll(0,600);check(x.player.pump(),'Hydratation non déclenchée');await interrupt(x,()=>check(x.nav(),'Navigation refusée'));check(x.player.status().phase==='idle','Interruption non attestée');await launch();check(!x.player.pump(),'Relance prématurée');x.roll(601,605);await launch();equal([['hydratation','cancelled',false],['navigation','ended',true],['hydratation','ended',true]]);break;
   case 3:x.roll(0,600);await launch();check(x.status().rolling.pending===1,'Rappel perdu après erreur');check(!x.player.pump(),'Relance prématurée');x.roll(601,605);await launch();equal([['hydratation','error',false],['hydratation','ended',true]]);break;
   case 4:x.patch({voiceMode:'silencieux'});x.roll(0,600);check(!x.player.pump(),'Annonce en mode silencieux');x.patch({voiceMode:'actif'});check(!x.player.pump(),'Rattrapage interdit');x.roll(601,1200);await launch();equal([['hydratation','ended',true]]);break;
   default:throw Error('Scénario inconnu');
  }
  check(!x.player.pump(),'Annonce supplémentaire');return {ok:true,results:x.results,rolling:x.status().rolling};
 }catch(e){return {ok:false,error:String(e),results:x.results,rolling:x.status().rolling};}
 finally{x.stop();}
}
