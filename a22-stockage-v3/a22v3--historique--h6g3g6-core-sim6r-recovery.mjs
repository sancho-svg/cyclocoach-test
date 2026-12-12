import {targetKey,correction,initial,step,scenarios} from './a22v3--historique--h6g3g6-core-sim6r-core.mjs';
export const CONFIRM='Fréquence de pédalage cible atteinte.';
export const STABLE=5;
export const valid=s=>!!(s?.gpsOK&&s.motion==='Pédalage'&&s.cadLinked&&Number.isFinite(s.cadence)&&s.cadence>0&&targetKey(s.target));
const side=s=>s.cadence<s.target[0]?-1:s.cadence>s.target[1]?1:0;
export function recovery(log=()=>{}){let episode=null,serial=0,last=null;const emit=(event,extra={})=>log({event,id:episode?.id??null,t:last?.t??null,...extra});
 function cancel(reason){if(episode){if(episode.phase==='diffusée')emit('fin du suivi après confirmation',{reason,maintienObserve:episode.lastInAt-episode.inSince});else emit('annulation',{reason,phase:episode.phase});episode=null;}}
 return {
  observe(s,fresh=true){const prev=last;last=s;if(!episode)return;
   if(!fresh||!valid(s)||targetKey(s.target)!==episode.key||!prev||s.t<=prev.t||s.t-prev.t>1){cancel('mesure, continuité ou cible invalide');return;}
   const d=side(s);if(!d&&episode.inSince!==null)episode.lastInAt=s.t;if(d&&d!==episode.side){cancel('écart opposé');return;}
   if(episode.phase==='lecture')return;
   if(episode.phase==='proposée'||episode.phase==='diffusée'){if(d)cancel('sortie de la cible');return;}
   if(d){if(episode.inSince!==null)emit('stabilisation interrompue');episode.inSince=null;episode.phase='observation';return;}
   if(episode.inSince===null){episode.inSince=s.t;episode.lastInAt=s.t;emit('retour observé',{depuisFinCorrection:s.t-episode.finishedAt});}
   if(s.t-episode.inSince>=STABLE){episode.phase='prête';}
  },
  begin(m,s){if(!valid(s)||m?.type!=='cadence'||correction(s.target,s.cadence)!==m.text||targetKey(s.target)!==m.targetKey)return false;cancel('nouvelle correction');last=s;episode={id:++serial,key:targetKey(s.target),side:side(s),m,phase:'lecture',inSince:null,startedAt:s.t};emit('correction commencée',{mode:'temps fictif'});return true;},
  complete(m,s){if(!episode||episode.phase!=='lecture'||episode.m!==m||!valid(s)||targetKey(s.target)!==episode.key||last?.t!==s.t)return false;episode.phase='observation';episode.finishedAt=s.t;emit('fin technique correction',{mode:'temps fictif'});return true;},
  decorate(s){if(episode?.phase==='prête'&&valid(s)&&side(s)===0&&!s.message){episode.phase='proposée';emit('confirmation proposée',{stabilisation:s.t-episode.inSince,depuisFinCorrection:s.t-episode.finishedAt});return {...s,type:'confirmation',message:CONFIRM,recoveryId:episode.id};}return {...s,recoveryId:episode?.phase==='proposée'?episode.id:null};},
  delivered(m){if(episode?.phase==='proposée'&&m?.type==='confirmation'&&m.recoveryId===episode.id){emit('confirmation lancée');episode.phase='diffusée';return true;}return false;},
  cancel, get phase(){return episode?.phase??null;}
 };}
export function eligibleConfirmation(m,s){return m?.type==='confirmation'&&m.text===CONFIRM&&valid(s)&&side(s)===0&&m.targetKey===targetKey(s.target)&&Number.isInteger(m.recoveryId)&&s.recoveryId===m.recoveryId&&s.t>=m.t&&s.t-m.t<=10;}
export function freshFrame(f){return !!(f?.gps&&f.cad?.linked&&Number.isFinite(f.cad.value)&&f.cad.value>0);}
// The old scenarios stay unchanged. These tails provide sufficient continuous observations after the correction.
const extended=(index,n=18)=>{const a=structuredClone(scenarios[index].frames);const last=a.at(-1),delta=5,grade=index===3||index===7?5:0;for(let j=1;j<=n;j++)a.push({...last,t:last.t+j,gps:{...last.gps,d:last.gps.d+j*delta,z:last.gps.z+j*delta*grade/100}});return a;};
export const extraScenarios=[{name:'Confirmation : cadence basse en montée',frames:extended(3)},{name:'Confirmation : cadence haute sur le plat',frames:extended(6)},{name:'Confirmation : retour trop bref puis perte de cadence',frames:(()=>{const a=extended(3,10).slice(0,34);const last=a.at(-1);for(let j=1;j<=10;j++)a.push({...last,t:last.t+j,gps:{...last.gps,d:last.gps.d+5*j,z:last.gps.z+.25*j},cad:{linked:false}});return a;})()}];
export function recoveryTests(){const base=(t,cadence=75,more={})=>({t,gpsOK:true,motion:'Pédalage',cadLinked:true,cadence,target:[89,91],...more});const msg=s=>({type:'cadence',text:correction(s.target,s.cadence),targetKey:targetKey(s.target)});const setup=(s=base(1))=>{const r=recovery(),m=msg(s);r.observe(s);r.begin(m,s);r.complete(m,s);return r;};const feed=(r,t,c=90,more={},fresh=true)=>{let s=base(t,c,more);r.observe(s,fresh);return r.decorate(s);};const settle=(r)=>{let s;for(let t=2;t<=7;t++)s=feed(r,t);return s;};const cases=[
 ['Pas de confirmation sans correction',()=>{let r=recovery();return !settle(r).message;}],
 ['Cinq secondes écoulées, pas cinq échantillons',()=>{let r=setup();for(let t=2;t<=6;t++)if(feed(r,t).message)return false;return feed(r,7).message===CONFIRM;}],
 ['Cadence haute corrigée',()=>settle(setup(base(1,105))).message===CONFIRM],
 ['Borne basse incluse',()=>{let r=setup();let x;for(let t=2;t<=7;t++)x=feed(r,t,89);return x.message===CONFIRM;}],
 ['Borne haute incluse',()=>{let r=setup();let x;for(let t=2;t<=7;t++)x=feed(r,t,91);return x.message===CONFIRM;}],
 ['Une seule proposition',()=>{let r=setup();settle(r);return !feed(r,8).message;}],
 ['Pas de confirmation avant fin technique',()=>{let r=recovery(),s=base(1);r.observe(s);r.begin(msg(s),s);return !settle(r).message;}],
 ['Retour instable remet le délai à zéro',()=>{let r=setup();feed(r,2);feed(r,3);feed(r,4,75);for(let t=5;t<=9;t++)if(feed(r,t).message)return false;return feed(r,10).message===CONFIRM;}],
 ['Perte GPS annule',()=>{let r=setup();feed(r,2,90,{gpsOK:false});return !feed(r,3).message&&r.phase===null;}],
 ['Perte cadence annule',()=>{let r=setup();feed(r,2,null,{cadLinked:false});return r.phase===null;}],
 ['Roue libre annule',()=>{let r=setup();feed(r,2,0,{motion:'Roue libre probable'});return r.phase===null;}],
 ['Arrêt annule',()=>{let r=setup();feed(r,2,90,{motion:'Arrêt probable'});return r.phase===null;}],
 ['Changement cible annule',()=>{let r=setup();feed(r,2,90,{target:[89,94]});return r.phase===null;}],
 ['Mesure non renouvelée annule',()=>{let r=setup();feed(r,2,90,{},false);return r.phase===null;}],
 ['Trou temporel annule',()=>{let r=setup();feed(r,3);return r.phase===null;}],
 ['Écart opposé annule',()=>{let r=setup();feed(r,2,105);return r.phase===null;}],
 ['Priorité existante reporte confirmation',()=>{let r=setup();for(let t=2;t<=6;t++)feed(r,t);let a=feed(r,7,90,{type:'navigation',message:'Tourner'});return a.type==='navigation'&&feed(r,8).message===CONFIRM;}],
 ['Confirmation en attente invalidée après sortie de cible',()=>{let r=setup(),s=settle(r),m={type:s.type,text:s.message,t:s.t,targetKey:targetKey(s.target),recoveryId:s.recoveryId};return eligibleConfirmation(m,s)&&!eligibleConfirmation(m,feed(r,8,75));}],
 ['Confirmation en attente périmée',()=>{let r=setup(),s=settle(r),m={type:s.type,text:s.message,t:s.t,targetKey:targetKey(s.target),recoveryId:s.recoveryId};return !eligibleConfirmation(m,{...s,t:18});}],
 ['Confirmation sans identité refusée',()=>!eligibleConfirmation({type:'confirmation',text:CONFIRM,t:1,targetKey:'89:91'},base(1,90))],
 ['Annulation volontaire efface épisode',()=>{let r=setup();r.cancel('arrêt');return r.phase===null&&!settle(r).message;}],
 ['Journal distingue fin correction et retour observé',()=>{let e=[],r=recovery(x=>e.push(x)),s=base(1),m=msg(s);r.observe(s);r.begin(m,s);r.complete(m,s);settle(r);return e.some(x=>x.event==='retour observé'&&x.depuisFinCorrection===1)&&e.some(x=>x.event==='confirmation proposée'&&x.stabilisation===5);}],
 ['Fin ancienne ne valide pas nouveau message',()=>{let r=recovery(),s=base(1),m=msg(s);r.observe(s);r.begin(m,s);r.cancel('arrêt');r.begin(msg(s),s);return !r.complete(m,s);}],
 ['Stabilisation prête mais écart revenu avant proposition',()=>{let r=setup();for(let t=2;t<=6;t++)feed(r,t);feed(r,7,90,{message:'Tourner',type:'navigation'});return !feed(r,8,75).message&&!feed(r,9).message;}],
 ['Maintien observé après confirmation',()=>{let e=[],r=recovery(x=>e.push(x)),s=base(1),m=msg(s);r.observe(s);r.begin(m,s);r.complete(m,s);let a=settle(r);r.delivered({type:'confirmation',recoveryId:a.recoveryId});feed(r,8);feed(r,9);feed(r,10,75);return e.some(x=>x.event==='fin du suivi après confirmation'&&x.maintienObserve===7);}],
 ['Scénarios étendus distincts des originaux',()=>scenarios.length===8&&extraScenarios.length===3&&scenarios[3].frames.length===35&&extraScenarios[0].frames.length===53]
 ];return cases.map(([name,fn])=>{try{return {name:'SIM2.3B — '+name,ok:!!fn()};}catch(e){return {name,ok:false,error:String(e)};}});}

export function interactiveStep(s,f,r){s=step(s,f);r.observe(s.last,freshFrame(f));s.last=r.decorate(s.last);s.history[s.history.length-1]=s.last;if(s.last.type==='cadence'){const m={type:'cadence',text:s.last.message,targetKey:targetKey(s.last.target)};r.begin(m,s.last);r.complete(m,s.last);}if(s.last.type==='confirmation')r.delivered({type:s.last.type,recoveryId:s.last.recoveryId});return s;}
export function interactiveRecoveryTests(){return extraScenarios.map((v,i)=>{let r=recovery(),s=initial();for(const f of v.frames)s=interactiveStep(s,f,r);const a=s.history.filter(x=>x.type==='confirmation');return {name:'SIM2.3B — Parcours complet : '+v.name,ok:i===2?a.length===0:a.length===1&&a[0].t===(i===0?36:31)&&a[0].message===CONFIRM};});}
