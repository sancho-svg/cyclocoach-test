// H6-G3A1: pure tracking model, no storage/network access.
import {validateTracking as validateLegacy,emptyTracking as emptyLegacy, freeze as freezeLegacy,eligible as eligibleLegacy,assessment as assessLegacy} from './h6d2-tracking.mjs';
import {dayKey} from './h6d2-planner.mjs';
const fail=(ok,msg)=>{if(!ok)throw Error(msg)};
const copy=x=>JSON.parse(JSON.stringify(x));
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const dateOf=x=>dayKey(new Date(x));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const cleanPlan=(p,day,created)=>{
 // Reuse the existing strict plan validator, including blocks, FC and cadence.
 if(p?.type==='repos'){
  fail(p.A?.minutes===0&&Array.isArray(p.A.blocks)&&p.A.blocks.every(b=>b.minutes===0),'Repos invalide');
  const tmp=copy(p);tmp.A.minutes=1;tmp.A.blocks=[{name:'Validation interne',minutes:1,hr:null,instruction:''}];
  const clean=freezeLegacy(emptyLegacy(),{state:'Prescription du jour',date:day,plan:tmp},new Date(created)).items[0].plan;
  // Validate the original zero-minute blocks and fields through the legacy validator as B.
  const check=copy(tmp);check.B=copy(p.A);const a=freezeLegacy(emptyLegacy(),{state:'Prescription du jour',date:day,plan:check},new Date(created)).items[0].plan.B;
  clean.A=a;return clean;
 }
 return freezeLegacy(emptyLegacy(),{state:'Prescription du jour',date:day,plan:p},new Date(created)).items[0].plan;
};
export const empty=()=>({version:2,kind:'H6-G3A-tracking',items:[]});
export function migrate(s){const old=validateLegacy(s);return validate({...empty(),items:old.items.map(x=>({...x,origin:'legacy',revisions:[],departure:null,annotation:null}))});}
export function validate(s){
 fail(s?.version===2&&s.kind==='H6-G3A-tracking'&&Array.isArray(s.items),'Suivi H6-G3A incompatible');
 const base=validateLegacy({...emptyLegacy(),items:s.items});
 return {...empty(),items:base.items.map((x,i)=>{
  const raw=s.items[i];fail(['legacy','native'].includes(raw.origin)&&Array.isArray(raw.revisions)&&raw.revisions.length<=100,'Historique invalide');
  let prev=x.created;let last=x.plan;const revisions=raw.revisions.map(r=>{fail(iso(r.created)&&r.created>prev&&dateOf(r.created)===x.day,'Horodatage adaptation invalide');const p=cleanPlan(r.plan,x.day,r.created);fail(!same(last,p),'Adaptation identique');prev=r.created;last=p;return {created:r.created,plan:p};});
  const departure=raw.departure;
  if(departure!==null){fail(departure&&iso(departure.confirmedAt)&&dateOf(departure.confirmedAt)===x.day&&departure.confirmedAt>=prev&&departure.revision===prev&&last.A.minutes>0,'Confirmation départ invalide');}
  if(raw.origin==='native'&&x.rideId)fail(departure!==null,'Lien sans départ confirmé');
  if(x.cancelled)fail(departure===null,'Annulation après confirmation');
  const a=raw.annotation;let annotation=null;
  if(a!==null){fail(raw.origin==='legacy'&&a&&iso(a.recordedAt)&&a.recordedAt>=x.created&&typeof a.text==='string'&&a.text.trim()&&a.text.length<=2000,'Annotation historique invalide');annotation={recordedAt:a.recordedAt,text:a.text};}
  return {...x,origin:raw.origin,revisions,departure:departure===null?null:{confirmedAt:departure.confirmedAt,revision:departure.revision},annotation};
 })};
}
const item=(s,key)=>{const x=s.items.find(x=>x.created===key);fail(x,'Prescription inconnue');return x;};
const latest=x=>x.revisions.at(-1)??{created:x.created,plan:x.plan};
const checkDay=(day,rows,now)=>{fail(now instanceof Date&&Number.isFinite(+now)&&dateOf(now)===day,'Seul le jour courant est modifiable');fail(Array.isArray(rows),'Inventaire requis');fail(!rows.some(r=>{const t=Date.parse(r.report?.date);return Number.isFinite(t)&&t<=+now&&dateOf(t)===day;}),'Activité du jour déjà commencée dans les FIT connus');};
export function create(s,entry,rows,now){s=validate(s);checkDay(entry.date,rows,now);const legacy=freezeLegacy({...emptyLegacy(),items:s.items},entry,now);const x=legacy.items.at(-1);s.items.push({...x,origin:'native',revisions:[],departure:null,annotation:null});return validate(s);}
export function revise(s,key,entry,rows,now){s=validate(s);const x=item(s,key);checkDay(x.day,rows,now);fail(!x.cancelled&&!x.rideId&&!x.departure&&entry.date===x.day&&entry.state==='Prescription du jour','Adaptation non autorisée');const previous=latest(x);fail(now.toISOString()>previous.created,'Horodatage non croissant');const p=cleanPlan(entry.plan,x.day,now.toISOString());fail(!same(p,previous.plan),'Aucune modification de prescription');x.revisions.push({created:now.toISOString(),plan:p});return validate(s);}
export function confirmDeparture(s,key,rows,now,confirmed){s=validate(s);const x=item(s,key);checkDay(x.day,rows,now);fail(confirmed===true&&!x.cancelled&&!x.rideId&&!x.departure,'Confirmation explicite requise');const p=latest(x);fail(p.plan.A.minutes>0&&+now>=Date.parse(p.created),'Prescription de repos ou date invalide');x.departure={confirmedAt:now.toISOString(),revision:p.created};return validate(s);}
export function effective(x){const p=latest(x);return x.departure&&x.departure.revision===p.created?{...x,created:x.departure.confirmedAt,plan:p.plan}:null;}
export function associate(s,key,rid,rows,now){s=validate(s);const x=item(s,key),p=effective(x);fail(!x.cancelled&&!x.rideId&&p,'Prescription réellement applicable non confirmée');fail(!s.items.some(y=>y.rideId===rid),'FIT déjà associé');fail(eligibleLegacy(p,rows,now).some(r=>r.id===rid),'FIT antérieur à la confirmation, absent ou non terminé');x.rideId=rid;return validate(s);}
export function assessment(x,row,now){const p=effective(x);fail(p,'Prescription applicable non confirmée : comparaison officielle indisponible');return assessLegacy(p,row,now);}
export function annotateLegacy(s,key,note,now){s=validate(s);const x=item(s,key);fail(x.origin==='legacy'&&!x.annotation,'Annotation déjà présente ou historique non hérité');x.annotation={recordedAt:now.toISOString(),text:note};return validate(s);}
export function unlink(s,key){s=validate(s);const x=item(s,key);fail(x.rideId,'Aucun lien');x.rideId=null;return validate(s);}
export function cancel(s,key){s=validate(s);const x=item(s,key);fail(!x.cancelled&&!x.rideId&&!x.departure,'Annulation non autorisée');x.cancelled=true;return validate(s);}
