import {createVoiceCoordinator} from './coordinator.mjs';
import {guidedCandidate,guidedPolicy,audioEligibility} from '../banc-r14q-voix-guidee/guidance.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const view=(role='work',extra={})=>({simulation:true,activePrescription:false,actualAudioEnabled:false,state:'active',epoch:1,phase:{id:'phase-1',role,metric:'heart',range:[120,130],heartCeiling:140,...extra}});
 function fixture(){const c=createVoiceCoordinator({mode:'simulation',eligible:()=>true,targetKey:a=>a?.join(':'),correction:()=>null,guidancePolicy:guidedPolicy,importantAlerts:true});let s={mode:'simulation',epoch:c.start(),t:0,suspended:false,localAudioReady:true,voiceMode:'actif',functions:{hydration:true,navigation:true,cadenceCorrection:true,guidedWorkout:true},gpsOK:true,routeCertain:true,routeRevision:'demo',cadenceConfirmed:true,navigationHold:false,target:[89,91],cadence:80,direction:'basse',type:'cadence',message:'fixture',guidedMode:true,guidedActive:true};
 const patch=p=>{s={...s,...p};c.tick(s)};
 const at=(t,v=view())=>patch({t,rollingEvidence:{timeMs:t*1000,kind:'moving'},guidedActive:v.state==='active',guidedCandidate:guidedCandidate(v,'demo',t*1000)});
 return {c,patch,at,offer:()=>c.offer(s,s.guidedCandidate),nav:()=>c.offer(s,{type:'navigation',action:'offRoute',eventId:'nav',routeRevision:'demo'}),cad:()=>c.offer(s,{type:'cadence',text:s.message}),take:()=>c.take(s),finish:(m,outcome='ended')=>c.finish(m,outcome,s)};
 }
 test('annonce cardiaque de phase uniquement en mode guidé',()=>{const f=fixture();f.at(1);return f.offer()&&f.take()?.text.includes('120 à 130 pulsations')});
 test('absence de guidage en sortie ordinaire',()=>{const f=fixture();f.at(1);f.patch({guidedMode:false});return !f.offer()&&f.cad()&&f.take()?.type==='cadence'});
 test('phase de récupération ne demande pas hausse de FC',()=>guidedCandidate(view('recovery'),'demo',1000).text==='Récupération. Ne dépasse pas 130 pulsations.');
 test('récupération prolongée distincte',()=>guidedCandidate(view('recovery',{extendingRecovery:true}),'demo',1000).kind==='extension');
 test('cible cadence explicite',()=>guidedCandidate(view('work',{metric:'cadence',range:[89,91]}),'demo',1000).text.includes('89 à 91 tours par minute'));
 test('phase tenue, pause ou arrêt interdit candidature',()=>['held','paused','completed','interrupted'].every(state=>guidedCandidate({...view(),state},'demo',1000)===null));
 test('cible cardiaque hors plafond refusée',()=>guidedCandidate(view('work',{range:[130,150]}),'demo',1000)===null);
 test('navigation puis hydratation puis consigne guidée',()=>{const f=fixture();for(let i=0;i<=600;i++)f.at(i);if(!f.offer()||!f.nav())return false;const a=f.take();f.finish(a);const b=f.take();f.finish(b);return a.type==='navigation'&&b.type==='hydratation'&&f.take()?.type==='guidage'});
 test('cadence ordinaire silencieuse pendant guidage',()=>{const f=fixture();f.at(1);return !f.cad()});
 test('navigation interrompt une consigne en lecture',()=>{const f=fixture();f.at(1);f.offer();const a=f.take();f.nav();return f.c.status.cancelRequested&&!f.finish(a).completed&&f.take()?.type==='navigation'});
 test('changement de phase retire ancienne consigne',()=>{const f=fixture();f.at(1);f.offer();f.at(2,{...view('recovery'),epoch:2,phase:{...view('recovery').phase,id:'phase-2'}});return f.take()===null&&f.offer()&&f.take()?.text.startsWith('Récupération')});
 test('pas de répétition après lecture réussie',()=>{const f=fixture();f.at(1);f.offer();const a=f.take();f.finish(a);f.at(2);return !f.offer()});
 test('consigne annulée avant lecture peut être revalidée',()=>{const f=fixture();f.at(1);f.offer();f.patch({navigationHold:true});if(f.take())return false;f.patch({navigationHold:false});f.at(2);return f.offer()&&f.take()?.type==='guidage'});
 test('mode silencieux respecté',()=>{const f=fixture();f.at(1);f.patch({voiceMode:'silencieux'});return !f.offer()&&!f.take()});
 test('alerte technique prioritaire',()=>{const f=fixture();f.at(1);f.offer();f.patch({importantAlertCodes:['interruption']});return f.take()?.type==='alerte'});
 test('catalogue Antoine ne contient pas ce clip et aucun son réel',()=>{const a=audioEligibility(guidedCandidate(view(),'demo',1000));return !a.approvedExactClip&&!a.realAudioEnabled});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
