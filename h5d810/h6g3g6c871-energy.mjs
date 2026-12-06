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

// Strict decimal input, independent of the browser's locale.
export function parseDecimal(value){
 if(typeof value!=='string')return NaN;
 const s=value.trim();
 return /^[0-9]+(?:[.,][0-9]+)?$/.test(s)?Number(s.replace(',','.')):NaN;
}
export function manualObservation(fields,saved){
 if(!contexts.includes(fields.context))throw Error('Contexte : choisir une option valide.');
 const start=parseDecimal(fields.start),end=parseDecimal(fields.end),minutes=parseDecimal(fields.minutes);
 if(!pct(start))throw Error('Batterie départ (%) : saisir un nombre entre 0 et 100.');
 if(!pct(end))throw Error('Batterie fin (%) : saisir un nombre entre 0 et 100.');
 if(end>start)throw Error('Batterie fin (%) : hausse de jauge, observation refusée.');
 if(!Number.isFinite(minutes)||minutes<=0||minutes>1440)throw Error('Durée réelle (min) : saisir un nombre supérieur à 0 et inférieur ou égal à 1440 ; virgule ou point accepté.');
 if(typeof fields.note!=='string'||fields.note.length>200)throw Error('Notes : maximum 200 caractères.');
 if(fields.confirm!==true)throw Error('Confirmation requise : vérifier les conditions réelles et cocher la case.');
 const o={source:'manuel',context:fields.context,start,end,minutes,charging:false,interrupted:false,saved,note:fields.note.trim()};
 if(!validRecord(o))throw Error('Observation invalide : horodatage ou format non conforme.');
 return o;
}
export function referenceFields(){return {context:reference.context,start:String(reference.start),end:String(reference.end),minutes:String(reference.minutes),note:'C85 06/12/2026 : écran resté allumé, sans GPS ni BLE ; luminosité approximative 15–20 % (capture après essai).',confirm:false};}
