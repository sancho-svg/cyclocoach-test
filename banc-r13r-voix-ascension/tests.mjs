import {createVoiceCoordinator} from '../banc-r6b-voix/coordinator.mjs';
import {candidateFor,ascentPolicy,audioEligibility,ASCENT_TEXT} from './voice-bridge.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{let ok=false;try{ok=f()===true}catch{}checks.push({name,ok})};
 function fixture(){const c=createVoiceCoordinator({mode:'simulation',eligible:()=>true,targetKey:a=>a?.join(':'),correction:()=>null,navigationPolicy:ascentPolicy,regulationPolicy:()=>true});let s={mode:'simulation',epoch:c.start(),t:0,suspended:false,localAudioReady:true,voiceMode:'actif',functions:{hydration:true,navigation:true,cadenceCorrection:true},gpsOK:true,routeCertain:true,routeRevision:'demo',cadenceConfirmed:true,navigationHold:false,turnPending:false,target:[89,91],cadence:80,direction:'basse',type:'cadence',message:'fixture'};const patch=(p={})=>{s={...s,...p};return s};
 const at=(t,d=35,extra={})=>patch({t,rollingEvidence:{timeMs:t*1000,kind:'moving'},ascentApproach:{climbId:'a',routeRevision:'demo',forward:true,reliable:true,distanceM:d,t,...extra}});
 const offer=()=>{const event={type:'ascent-approach',climbId:'a',distanceM:s.ascentApproach?.distanceM},n=candidateFor(s,event);if(!n)return false;patch({navigationCandidate:n});return c.offer(s,n)};
 return {c,at,patch,offer,get s(){return s}};
 }
 test('annonce candidate 35 m',()=>{const f=fixture();f.at(1);return f.offer()&&f.c.take(f.s)?.text===ASCENT_TEXT});
 test('limites 20 et 50 m incluses',()=>[20,50].every(d=>{const f=fixture();f.at(1,d);return f.offer()}));
 test('hors fenêtre refusé',()=>[19,51].every(d=>{const f=fixture();f.at(1,d);return !f.offer()}));
 test('virage prioritaire supprime candidature',()=>{const f=fixture();f.at(1);f.patch({turnPending:true});return !f.offer()});
 test('virage arrivé avant lecture invalide file',()=>{const f=fixture();f.at(1);if(!f.offer())return false;f.patch({turnPending:true});return f.c.take(f.s)===null});
 test('cap inverse ou incertain refusé',()=>[{forward:false},{reliable:false}].every(x=>{const f=fixture();f.at(1,35,x);return !f.offer()}));
 test('progression ancienne refusée',()=>{const f=fixture();f.at(5,35,{t:0});return !f.offer()});
 test('changement de parcours invalide file',()=>{const f=fixture();f.at(1);f.offer();f.patch({routeRevision:'other'});return f.c.take(f.s)===null});
 test('candidat expiré même avec GPS récent',()=>{const f=fixture();f.at(1);f.offer();f.at(5,25);return f.c.take(f.s)===null});
 test('distance trop faible avant lecture',()=>{const f=fixture();f.at(1);f.offer();f.at(2,19);return f.c.take(f.s)===null});
 test('une candidature par montée et révision',()=>{const f=fixture();f.at(1);if(!f.offer())return false;const m=f.c.take(f.s);f.c.finish(m,'ended',f.s);f.at(2,30);return !f.offer()});
 test('pause invalide une lecture simulée',()=>{const f=fixture();f.at(1);f.offer();const m=f.c.take(f.s);f.patch({suspended:true});f.c.tick(f.s);return f.c.status.cancelRequested&&!f.c.finish(m,'ended',f.s).completed});
 test('arrivée au pied annule lecture devenue obsolète',()=>{const f=fixture();f.at(1);f.offer();const m=f.c.take(f.s);f.at(2,0);f.c.tick(f.s);return f.c.status.cancelRequested&&!f.c.finish(m,'ended',f.s).completed});
 test('priorité navigation avant hydratation et cadence',()=>{const f=fixture();for(let i=0;i<=600;i++){f.at(i);f.c.tick(f.s)}if(!f.offer()||!f.c.offer(f.s,{type:'cadence',text:'fixture'}))return false;const order=[];for(let i=0;i<3;i++){const m=f.c.take(f.s);if(!m)return false;order.push(m.type);f.c.finish(m,'ended',f.s)}return order.join(',')==='navigation,hydratation,cadence'});
 test('mode silencieux ne génère pas candidature',()=>{const f=fixture();f.at(1);f.patch({voiceMode:'silencieux'});return !f.offer()});
 test('bibliothèque Antoine actuelle sans clip dédié, lecture réelle interdite',()=>{const a=audioEligibility();return a.approvedCatalogueContainsClip===false&&a.realPlaybackEnabled===false});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
