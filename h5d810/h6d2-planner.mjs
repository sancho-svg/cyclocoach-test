import {adaptive} from './d57-wellness.mjs';
import {weekDates,dayKey,duration,weeklyTotals} from './d57-next.mjs';
import {grid} from './d57-sport.mjs';
export {weekDates,dayKey,weeklyTotals};
export const empty=()=>({version:1,days:{},journal:{}});
const validDate=k=>/^\d{4}-\d{2}-\d{2}$/.test(k)&&Number.isFinite(+new Date(k+'T12:00:00'))&&dayKey(new Date(k+'T12:00:00'))===k;
export function validate(s){if(!s||s.version!==1||!s.days||!s.journal||typeof s.days!=='object'||typeof s.journal!=='object'||Array.isArray(s.days)||Array.isArray(s.journal))throw Error('Format H6-D incompatible');const out=empty();for(const [k,v] of Object.entries(s.days)){if(!validDate(k)||v!==true)throw Error('Disponibilité invalide');out.days[k]=true;}for(const [k,v] of Object.entries(s.journal)){if(!validDate(k)||!v||!Number.isInteger(v.fatigue)||v.fatigue<0||v.fatigue>10||!['good','normal','poor'].includes(v.sleep)||typeof v.pain!=='boolean')throw Error('Ressenti invalide');out.journal[k]={fatigue:v.fatigue,sleep:v.sleep,pain:v.pain};}return out;}
export function planWeeks(reports,state,profile,now=new Date(),targets=grid,feedback=null){
 state=validate(state);const today=dayKey(now), journal=state.journal[today], done=new Set(reports.map(r=>dayKey(new Date(r.date))));let previous=null,previousType=null;
 return [...weekDates(0,now),...weekDates(1,now)].map(date=>{
 if(done.has(date))return {date,state:'Réalisé'};if(date<today)return {date,state:'Passé'};if(!state.days[date])return {date,state:'Indisponible'};
 const actual=date===today, time=actual?now:new Date(date+'T12:00:00');
 const adjacent=previous!==null&&(Date.parse(date)-Date.parse(previous))<=86400000;
 const cap=actual?Math.min(120,feedback?.cap??120):90;const minutes=duration(reports,now.toISOString(),cap);
 const fatigue=actual?(journal?.fatigue??null):null;
 const pain=journal?.pain===true; // today's pain is not assumed resolved for provisional forecasts
 const effectiveFatigue=adjacent||journal?.sleep==='poor'&&actual?Math.max(fatigue??0,6):fatigue;
 const options={now:time.toISOString(),minutes,profile,targets,fatigue:effectiveFatigue,pain,mode:previousType==='cadence'?'free':'adaptive'};
 // No fictional future reports are inserted in the historical sample.
 let p=adaptive(reports,options,{journal:[],goals:[]});
 // A future plan based on today's fatigue is not an assessment of future recovery.
 if(actual&&feedback)p.reasons.push(feedback.reason);
 if(!actual)p.reasons.push('Prévision à réévaluer le jour même : sensations et activités futures inconnues.');
 if(adjacent)p.reasons.push('Jour consécutif à une séance prévue : récupération privilégiée.');
 if(previousType==='cadence'&&p.type==='endurance')p.reasons.push('Alternance prévisionnelle après une séance de cadence.');
 if(pain)p.reasons.push('Douleur déclarée aujourd’hui : pas de reprise automatique avant réévaluation.');
 if(actual&&journal?.sleep==='poor')p.reasons.push('Sommeil médiocre déclaré.');
 if(p.A.minutes){previous=date;previousType=p.type;}
 return {date,state:actual?'Prescription du jour':'Prévision',plan:p};
 });
}
