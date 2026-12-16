// R14Q: semantic guided-phase candidate. Simulation only. No audio synthesis.
import {expected} from '../a27-r1-antoine-p2/catalogue.mjs';
const roleText={warmup:'Échauffement',work:'Phase de travail',steady:'Effort régulier',progressive:'Effort progressif',recovery:'Récupération',cooldown:'Retour au calme',easy:'Effort facile'};
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
export function guidedCandidate(view,sessionKey,now){
 if(view?.simulation!==true||view.state!=='active'||view.activePrescription!==false||view.actualAudioEnabled!==false||typeof sessionKey!=='string'||!/^[a-zA-Z0-9_-]{1,60}$/.test(sessionKey)||!int(now,0,Number.MAX_SAFE_INTEGER)||!int(view.epoch,1,100000))return null;
 const p=view.phase;if(!p||!Object.hasOwn(roleText,p.role)||!/^phase-[1-9][0-9]*$/.test(p.id)||!['heart','cadence'].includes(p.metric)||!Array.isArray(p.range)||p.range.length!==2||!p.range.every(x=>int(x,p.metric==='heart'?35:15,220))||p.range[0]>p.range[1]||!int(p.heartCeiling,35,220)||p.metric==='heart'&&p.range[1]>p.heartCeiling)return null;
 const kind=p.extendingRecovery===true?'extension':'phase';
 if(kind==='extension'&&p.role!=='recovery')return null;
 const label=kind==='extension'?'Récupération prolongée':roleText[p.role];
 const target=p.metric==='heart'?(['warmup','recovery','cooldown','easy'].includes(p.role)?'Ne dépasse pas '+p.range[1]+' pulsations.':'Fréquence cardiaque cible, '+p.range[0]+' à '+p.range[1]+' pulsations.'):'Fréquence de pédalage cible, '+p.range[0]+' à '+p.range[1]+' tours par minute.';
 return Object.freeze({type:'guidage',eventId:sessionKey+'-'+p.id+'-'+kind,phaseEpoch:view.epoch,text:label+'. '+target,at:now,kind});
}
export function guidedPolicy(m,s,playing=false){
 const c=s.guidedCandidate;
 return s.guidedMode===true&&s.guidedActive===true&&c?.type==='guidage'&&m.eventId===c.eventId&&m.phaseEpoch===c.phaseEpoch&&m.text===c.text&&Number.isFinite(s.t)&&Number.isFinite(m.t)&&s.t>=m.t&&(playing||s.t-m.t<4)&&Number.isSafeInteger(c.at)&&Math.round(s.t*1000)>=c.at&&Math.round(s.t*1000)-c.at<4000;
}
export function audioEligibility(c){return {approvedExactClip:!!c&&expected.some(x=>x.text===c.text),realAudioEnabled:false,requiresAntoineExtension:true}}
