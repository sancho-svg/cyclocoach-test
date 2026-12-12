import {eligibleGear} from './a22v3--historique--h6g3g6-core-sim6r-gear.mjs';
import {eligibleConfirmation} from './a22v3--historique--h6g3g6-core-sim6r-recovery.mjs';
import {targetKey,correction,HYDRATION} from './a22v3--historique--h6g3g6-core-sim6r-core.mjs';
// Pure queue: no browser APIs. The caller supplies the current simulated state.
export const priority={navigation:0,hydratation:1,cadence:2,braquet:3,confirmation:4};
export function frenchVoices(voices){return Array.from(voices).filter(v=>v.localService===true&&String(v.lang).replace('_','-').toLowerCase()==='fr-fr');}
export function eligible(m,s){if(!m||!s||s.t<m.t)return false;if(m.type==='braquet')return eligibleGear(m,s);if(m.type==='confirmation')return eligibleConfirmation(m,s);if(m.type==='hydratation')return true;if(m.type==='navigation')return s.gpsOK&&s.t-m.t<=10;if(m.type==='cadence')return s.gpsOK&&s.motion==='Pédalage'&&s.cadLinked&&s.cadence!==null&&targetKey(s.target)!==null&&targetKey(s.target)===m.targetKey&&correction(s.target,s.cadence)===m.text&&s.direction===m.text&&s.t-m.t<=10;return false;}
export function queue(log=()=>{}){let pending=[],active=null,lastCad=-Infinity;
 function prune(s){pending=pending.filter(m=>{const ok=eligible(m,s);if(!ok)log('Écartée',m);return ok;});}
 return {offer(s){prune(s);if(!s?.message||!Object.hasOwn(priority,s.type))return;const m={type:s.type,text:s.message,t:s.t,targetKey:targetKey(s.target),recoveryId:s.recoveryId??null,gearId:s.gearId??null};if(!eligible(m,s))return;if(m.type!=='navigation'&&(active?.type===m.type||pending.some(x=>x.type===m.type)))return;if(m.type==='navigation'&&(active?.text===m.text||pending.some(x=>x.type===m.type&&x.text===m.text)))return;pending.push(m);log('En attente',m);},
 take(s){prune(s);if(active)return null;pending.sort((a,b)=>priority[a.type]-priority[b.type]||a.t-b.t);while(pending.length){const m=pending.shift();if(m.type==='cadence'&&s.t-lastCad<60){log('Écartée (temporisation)',m);continue;}active=m;if(m.type==='cadence')lastCad=s.t;return m;}return null;},
 finish(m){if(active!==m)return false;active=null;return true;},clear(){pending=[];active=null;lastCad=-Infinity;},get active(){return active;},get size(){return pending.length;}};}
export function voiceTests(){const base={t:600,gpsOK:true,motion:'Pédalage',cadLinked:true,cadence:75,target:[89,91],direction:correction([89,91],75)};const f=(type,text,t=600)=>({...base,t,type,message:text});const nav=f('navigation','Tourner à droite (fictif)'),drink=f('hydratation',HYDRATION,601),cad=f('cadence',base.direction,602);const add=q=>{q.offer(nav);q.offer(drink);q.offer(cad);};const tests=[
 ['Voix française locale exclusivement',()=>frenchVoices([{lang:'fr-FR',localService:false},{lang:'fr-CA',localService:true},{lang:'fr_FR',localService:true}]).length===1],
 ['Aucune voix locale : aucun repli distant',()=>frenchVoices([{lang:'fr-FR',localService:false}]).length===0],
 ['Navigation prioritaire même si proposée en dernier',()=>{let q=queue();q.offer({...cad,t:600});q.offer({...drink,t:600});q.offer(nav);return q.take(base).type==='navigation';}],
 ['Pas de seconde annonce avant fin',()=>{let q=queue();add(q);let m=q.take(cad);return m.type==='navigation'&&q.take(cad)===null;}],
 ['Hydratation conservée après navigation',()=>{let q=queue();add(q);let m=q.take(cad);q.finish(m);return q.take(cad).type==='hydratation';}],
 ['Cadence en troisième position',()=>{let q=queue();add(q);q.finish(q.take(cad));q.finish(q.take(cad));return q.take(cad).type==='cadence';}],
 ['Correction devenue inutile supprimée',()=>{let q=queue();add(q);let m=q.take(cad);q.finish(m);let s={...cad,t:603,direction:null,cadence:90};q.finish(q.take(s));return q.take(s)===null;}],
 ['Perte GPS invalide navigation et correction',()=>{let q=queue();add(q);let s={...cad,gpsOK:false};let m=q.take(s);return m.type==='hydratation'&&q.finish(m)&&q.take(s)===null;}],
 ['Perte cadence invalide correction',()=>{let q=queue();q.offer(cad);return q.take({...cad,cadLinked:false,cadence:null})===null;}],
 ['Correction périmée écartée',()=>{let q=queue();q.offer(cad);return q.take({...cad,t:613})===null;}],
 ['Navigation périmée écartée',()=>{let q=queue();q.offer(nav);return q.take({...base,t:611})===null;}],
 ['Pas de doublon hydratation',()=>{let q=queue();q.offer(drink);q.offer(drink);return q.size===1;}],
 ['Pas de doublon pendant lecture',()=>{let q=queue();q.offer(drink);q.take(drink);q.offer(drink);return q.size===0;}],
 ['Aucune annonce cardiaque',()=>{let q=queue();q.offer(f('heart','FC'));return q.size===0;}],
 ['Arrêt vide la file et invalide ancienne fin',()=>{let q=queue();add(q);let m=q.take(cad);q.clear();return !q.finish(m)&&!q.active&&q.size===0;}],
 ['Anti-répétition à la diffusion',()=>{let q=queue();q.offer(cad);q.finish(q.take(cad));let s={...cad,t:620};q.offer(s);return q.take(s)===null;}],
 ['Fin ancienne ne libère pas la nouvelle lecture',()=>{let q=queue();add(q);let m=q.take(cad);q.finish(m);let n=q.take(cad);return !q.finish(m)&&q.active===n;}]
 ];return tests.map(([name,fn])=>{try{return {name,ok:!!fn()};}catch(e){return {name,ok:false,error:String(e)};}});}

export function wordingVoiceTests(){const state=(target=[89,91],cadence=75,t=600)=>({t,gpsOK:true,motion:'Pédalage',cadLinked:true,cadence,target,direction:correction(target,cadence),message:correction(target,cadence),type:'cadence'});const cases=[
 ['SIM2.2 — File : correction haute conservée si pertinente',()=>{const q=queue(),s=state([93,96],105);q.offer(s);return q.take(s)?.text===s.message;}],
 ['SIM2.2 — File : changement de borne basse annule ancien message',()=>{const q=queue();q.offer(state());return q.take(state([90,91]))===null;}],
 ['SIM2.2 — File : changement de borne haute annule même texte',()=>{const q=queue();q.offer(state());return q.take(state([89,94]))===null;}],
 ['SIM2.2 — File : retour à la plage annule correction haute',()=>{const q=queue();q.offer(state([93,96],105));return q.take(state([93,96],94))===null;}],
 ['SIM2.2 — File : texte incompatible refusé',()=>{const q=queue();q.offer({...state(),message:'Accélérer'});return q.size===0;}],
 ['SIM2.2 — File : cible absente annule correction',()=>{const q=queue();q.offer(state());return q.take({...state(),target:null})===null;}]
 ];return cases.map(([name,fn])=>{try{return {name,ok:!!fn()};}catch(e){return {name,ok:false,error:String(e)};}});}

export function confirmationQueueTests(){const s={t:7,gpsOK:true,motion:'Pédalage',cadLinked:true,cadence:90,target:[89,91],direction:null,recoveryId:1,type:'confirmation',message:'Fréquence de pédalage cible atteinte.'};const cases=[['Confirmation après hydratation et navigation',()=>{let q=queue();q.offer(s);q.offer({...s,type:'hydratation',message:HYDRATION});q.offer({...s,type:'navigation',message:'Tourner'});let a=q.take(s);if(a.type!=='navigation')return false;q.finish(a);let b=q.take(s);if(b.type!=='hydratation')return false;q.finish(b);return q.take(s)?.type==='confirmation';}],['Confirmation obsolète écartée en file',()=>{let q=queue();q.offer(s);return q.take({...s,cadence:75,recoveryId:null})===null;}],['Confirmation identité différente refusée',()=>{let q=queue();q.offer(s);return q.take({...s,recoveryId:2})===null;}],['Pas de doublon de confirmation en file',()=>{let q=queue();q.offer(s);q.offer(s);return q.size===1;}]];return cases.map(([name,fn])=>{try{return {name:'SIM2.3B — File : '+name,ok:!!fn()};}catch(e){return {name,ok:false,error:String(e)};}});}

export function gearQueueTests(){const s={t:47,gpsOK:true,motion:'Pédalage',cadLinked:true,cadence:75,target:[89,91],direction:'Attention, fréquence de pédalage minimale 89.',gearId:1,gearText:'Attention, rajoute une dent.',type:'braquet',message:'Attention, rajoute une dent.'};const cases=[['Navigation et hydratation prioritaires',()=>{let q=queue();q.offer(s);q.offer({...s,type:'hydratation',message:HYDRATION});q.offer({...s,type:'navigation',message:'Tourner'});let a=q.take(s);if(a?.type!=='navigation')return false;q.finish(a);let b=q.take(s);if(b?.type!=='hydratation')return false;q.finish(b);return q.take(s)?.type==='braquet';}],['Conseil obsolète écarté',()=>{let q=queue();q.offer(s);return q.take({...s,gearId:null})===null;}],['Pas de doublon braquet',()=>{let q=queue();q.offer(s);q.offer(s);return q.size===1;}],['Conseil expiré écarté',()=>{let q=queue();q.offer(s);return q.take({...s,t:58})===null;}]];return cases.map(([name,fn])=>{try{return {name:'SIM2.3C — File : '+name,ok:!!fn()};}catch(e){return {name:'SIM2.3C — File : '+name,ok:false,error:String(e)};}});}
