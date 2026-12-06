export const contexts=['Écran seul','Anti-veille seule','Navigation hors ligne','Navigation en ligne','Autre'];
export const sources=['simulation','api','manuel','reference'];
const pct=n=>Number.isFinite(n)&&n>=0&&n<=100;
export const clamp=n=>Math.max(0,Math.min(100,n));
export function assess(o){
 if(!o||!sources.includes(o.source)||!contexts.includes(o.context)||!pct(o.start)||!pct(o.end)||!Number.isFinite(o.minutes)||o.minutes<=0||o.minutes>1440)return {ok:false,reason:'Données invalides'};
 if(o.interrupted||o.charging||o.end>o.start)return {ok:false,reason:'Interruption, recharge ou hausse de jauge : mesure non exploitable'};
 const drop=o.start-o.end,h=o.minutes/60;
 if(o.minutes<15||drop<2)return {ok:false,drop,reason:'Observation insuffisante : au moins 15 min et 2 points consommés'};
 return {ok:true,drop,rate:drop/h,low:Math.max(0,(drop-1)/h),high:(drop+1)/h,confidence:o.minutes>=60&&drop>=5?'Indicative renforcée':'Faible',source:o.source,context:o.context};
}
export function project(o,{battery,minutes,reserve,context}){
 if(!pct(battery)||!pct(reserve)||!Number.isFinite(minutes)||minutes<0||minutes>1440||!contexts.includes(context))return {ok:false,reason:'Paramètres de projection invalides'};
 const a=assess(o);if(!a.ok)return a;
 if(o.context!==context)return {ok:false,reason:'Contexte différent : projection refusée'};
 const h=minutes/60,raw=battery-a.rate*h,min=battery-a.high*h,max=battery-a.low*h;
 return {...a,arrival:clamp(raw),min:clamp(min),max:clamp(max),exhaustion:min<=0&&minutes>0,untilReserve:Math.max(0,(battery-reserve)/a.rate*60),untilReserveLow:Math.max(0,(battery-reserve)/a.high*60),status:battery<=reserve||max<reserve?'Réserve menacée':min<reserve?'Vigilance : réserve incertaine':'Réserve compatible avec le modèle',reserve,minutes};
}
export const reference={source:'reference',context:'Anti-veille seule',start:91,end:89,minutes:1069.692/60,charging:false,interrupted:false};
export function validRecord(o){return o&&['api','manuel'].includes(o.source)&&contexts.includes(o.context)&&pct(o.start)&&pct(o.end)&&Number.isFinite(o.minutes)&&o.minutes>0&&o.minutes<=1440&&typeof o.interrupted==='boolean'&&typeof o.charging==='boolean'&&Number.isFinite(o.saved)&&o.saved>0&&typeof o.note==='string'&&o.note.length<=200;}
export function parseRecords(raw){const a=JSON.parse(raw||'[]');if(!Array.isArray(a)||a.length>10||!a.every(validRecord))throw Error('Historique invalide : aucun remplacement');return a;}
export function appendRecord(raw,o){if(!validRecord(o))throw Error('Observation invalide');const a=parseRecords(raw);if(a.length>=10)throw Error('Historique plein : aucune ancienne observation remplacée');return JSON.stringify([...a,o]);}
export function observedLevel(b){return b&&Number.isFinite(b.level)&&b.level>=0&&b.level<=1&&typeof b.charging==='boolean'?{percent:Math.round(b.level*100),charging:b.charging}:null;}
