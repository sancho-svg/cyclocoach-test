import {createVoiceCoordinator} from './coordinator.mjs';
import {resolve} from '../a27-r1-antoine-p2/player.mjs';
import {runTests as prior} from '../banc-r6-hydratation/tests.mjs';
export function runTests(){
 const checks=prior().checks.map(x=>({...x,name:'R6 témoin — '+x.name}));
 const check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 function fixture(){const c=createVoiceCoordinator({mode:'simulation',eligible:()=>true,targetKey:a=>a?.join(':'),correction:()=>null,importantAlerts:true});let s={mode:'simulation',epoch:c.start(),t:0,suspended:false,localAudioReady:true,voiceMode:'actif',functions:{hydration:true,navigation:true,cadenceCorrection:true,gearCorrection:true},gpsOK:true,routeCertain:true,routeRevision:'r',cadenceConfirmed:true,gearContextOK:true,navigationHold:false,target:[93,96],cadence:80,direction:'basse',type:'cadence',message:'fixture'};function patch(p){s={...s,...p};c.tick(s)}function at(t,kind='moving'){patch({t,rollingEvidence:{timeMs:t*1000,kind}})}function roll(a,b,kind='moving'){for(let t=a;t<=b;t++)at(t,kind)}return {c,patch,at,roll,take:()=>c.take(s),finish:(m,outcome='ended')=>c.finish(m,outcome,s),nav:(id='n')=>c.offer(s,{type:'navigation',action:'offRoute',eventId:id,routeRevision:'r'}),cad:()=>c.offer(s,{type:'cadence',text:s.message}),stop:()=>c.stop(s)}}
 const due=()=>{let x=fixture();x.roll(0,600);return x};
 check('Temps mural seul : aucun rappel',()=>{let x=fixture();x.patch({t:1800});return !x.take()&&x.c.status.rolling.rollingMs===0});
 check('Avant 10 minutes : silence',()=>{let x=fixture();x.roll(0,599);return !x.take()});
 check('Rappel exact et clip Antoine hydratation',()=>{let x=due(),m=x.take();return m?.type==='hydratation'&&m.text==='Hydratation'&&resolve(m,null)==='hydratation'});
 check('Arrêt long exclu',()=>{let x=fixture();x.roll(0,300);x.roll(301,900,'still');x.roll(901,1201);return x.c.status.rolling.rollingMs===600000&&x.take()?.type==='hydratation'});
 check('Suspension sans pont temporel',()=>{let x=fixture();x.roll(0,300);x.patch({suspended:true});x.roll(301,600);x.patch({suspended:false});x.roll(601,900);return x.c.status.rolling.rollingMs===599000&&!x.take()});
 check('GPS indisponible : temps exclu',()=>{let x=fixture();x.roll(0,300);x.patch({gpsOK:false});x.roll(301,600);x.patch({gpsOK:true});x.roll(601,900);return x.c.status.rolling.rollingMs===599000&&!x.take()});
 check('Même instant répété : pas de double comptage',()=>{let x=fixture();x.roll(0,10);for(let i=0;i<20;i++)x.at(10);return x.c.status.rolling.rollingMs===10000});
 check('Preuve future rejetée',()=>{let x=fixture();x.at(0);x.patch({t:1,rollingEvidence:{timeMs:2000,kind:'moving'}});x.at(3);return x.c.status.rolling.rollingMs===0});
 check('Preuve périmée : rappel suspendu',()=>{let x=due();x.patch({t:605});return !x.take()&&x.c.status.rolling.pending===1});
 check('Navigation puis hydratation puis cadence',()=>{let x=due();x.nav();x.cad();let a=x.take();if(a?.type!=='navigation')return false;x.finish(a);let b=x.take();if(b?.type!=='hydratation')return false;x.finish(b);return x.take()?.type==='cadence'});
 check('Navigation préempte hydratation active',()=>{let x=due(),a=x.take();x.nav();return x.c.status.cancelRequested&&x.finish(a,'ended')?.completed===false&&x.take()?.type==='navigation'});
 check('Approche protégée : rappel différé',()=>{let x=due();x.patch({navigationHold:true});if(x.take())return false;x.at(601);x.patch({navigationHold:false});return x.take()?.type==='hydratation'});
 check('Alerte technique prioritaire',()=>{let x=due();x.patch({importantAlertCodes:['battery-critical']});return x.take()?.type==='alerte'});
 check('Erreur audio : délai avant nouvelle tentative',()=>{let x=due(),a=x.take();x.finish(a,'error');if(x.take())return false;x.roll(601,604);if(x.take())return false;x.at(605);return x.take()?.type==='hydratation'});
 check('Fin audio : pas de rappel en double',()=>{let x=due(),a=x.take();return x.finish(a)?.completed===true&&!x.take()&&x.c.status.rolling.pending===null});
 check('Ancien acquittement ne consomme pas la reprise',()=>{let x=due(),a=x.take();x.finish(a,'error');x.roll(601,605);let b=x.take();return !!b&&x.finish(a)===null&&x.c.status.active===b});
 check('Silence : pas de rattrapage',()=>{let x=fixture();x.patch({voiceMode:'silencieux'});x.roll(0,600);x.patch({voiceMode:'actif'});if(x.take())return false;x.roll(601,1200);return x.take()?.type==='hydratation'});
 check('Silence pendant lecture : annulation sans rattrapage',()=>{let x=due(),m=x.take();x.patch({voiceMode:'silencieux'});if(x.finish(m)?.completed!==false)return false;x.patch({voiceMode:'actif'});x.roll(601,610);return !x.take()});
 check('Mode réduit : hydratation seule',()=>{let x=due();x.patch({voiceMode:'réduit'});return !x.cad()&&x.take()?.type==='hydratation'});
 check('Audio indisponible : pas de lecture',()=>{let x=due();x.patch({localAudioReady:false});if(x.take())return false;x.at(601);x.patch({localAudioReady:true});return x.take()?.type==='hydratation'});
 check('Plusieurs échéances fusionnées',()=>{let x=fixture();x.patch({navigationHold:true});x.roll(0,1800);x.patch({navigationHold:false});let m=x.take();if(m?.slot!==3)return false;x.finish(m);return !x.take()});
 check('Nouvelle échéance préservée pendant lecture',()=>{let x=due(),a=x.take();x.roll(601,1200);x.finish(a);return x.take()?.slot===2});
 check('Arrêt de séance : aucune lecture',()=>{let x=due();x.stop();return !x.take()&&x.c.status.rolling.ended===true});
 check('Réinitialisation de session sans ancien rappel',()=>{let x=due();x.stop();let epoch=x.c.start();x.patch({epoch,t:0,rollingEvidence:{timeMs:0,kind:'moving'}});return !x.take()&&x.c.status.rolling.rollingMs===0});
 check('Témoignage rétrograde : pas de pont',()=>{let x=fixture();x.roll(0,10);x.patch({t:11,rollingEvidence:{timeMs:9000,kind:'moving'}});x.at(12);return x.c.status.rolling.rollingMs===10000});
 check('Témoignage contradictoire : pas de pont',()=>{let x=fixture();x.roll(0,10);x.at(10,'still');x.at(10,'moving');x.at(11);return x.c.status.rolling.rollingMs===10000});
 return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length};
}
