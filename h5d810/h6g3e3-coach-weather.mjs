import {activePoint,destinations,safeReport} from './h6g3e2-location.mjs';
import {assess,selectWindow,fetchForecast,compass} from './h6g3e1-weather.mjs';
import {dayKey} from './h6d2-planner.mjs';
import * as V from './h6g3a-tracking.mjs';
export const VERSION='H6-G3E3';
export const MAX_AGE=15*60000;
const copy=x=>structuredClone(x);
const fail=(ok,msg)=>{if(!ok)throw Error(msg);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function startFor(day,hour){fail(/^\d{4}-\d{2}-\d{2}$/.test(day)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(hour),'Choisir une heure de départ.');const d=new Date(day+'T'+hour+':00');fail(Number.isFinite(+d)&&dayKey(d)===day&&d.getHours()===+hour.slice(0,2)&&d.getMinutes()===+hour.slice(3),'Heure locale invalide.');return +d/1000;}
export function capture(entry,hour,p,rows,at){fail(entry?.plan?.A?.minutes>=15,'Séance active nécessaire.');const start=startFor(entry.date,hour),point=activePoint(p,at);const selected=selectWindow(rows,start,entry.plan.A.minutes,at/1000);return Object.freeze({day:entry.date,hour,start,minutes:entry.plan.A.minutes,point,at,rows:Object.freeze(selected.map(r=>Object.freeze({...r})))});}
export async function retrieve(entry,hour,p,{now=()=>Date.now(),fetcher,signal}={}){const at=now(),d=destinations(p,at);startFor(entry.date,hour); // validate window before network
 selectWindowCheck(entry,hour,at);const rows=await fetchForecast(d.weather,{fetcher,signal});return capture(entry,hour,p,rows,now());}
function selectWindowCheck(entry,hour,at){const start=startFor(entry.date,hour),m=entry.plan.A.minutes;fail(Number.isFinite(m)&&m>=15&&m<=480&&start>=at/1000-60&&start+m*60<=at/1000+5*86400,'Créneau futur de 15 à 480 min, dans les cinq prochains jours.');}
const max=(rows,k)=>{const a=rows.map(r=>r[k]).filter(Number.isFinite);return a.length?Math.max(...a):null;};
const min=(rows,k)=>{const a=rows.map(r=>r[k]).filter(Number.isFinite);return a.length?Math.min(...a):null;};
const val=(x,u)=>x===null?'inconnu':`${x} ${u}`;
export function summary(s){const r=s.rows;const dirs=[...new Set(r.map(x=>compass(x.wind_direction_10m)))].join('/');return `Météo Open-Meteo, prévision récupérée ${new Date(s.at).toISOString()}, départ prévu ${new Date(s.start*1000).toISOString()}, créneau initial ${s.minutes} min, point ${s.point.source==='gps'?'GPS':'manuel'} (coordonnées non conservées). T° ${val(min(r,'temperature_2m'),'°C')} à ${val(max(r,'temperature_2m'),'°C')}, vent max ${val(max(r,'wind_speed_10m'),'km/h')} ${dirs}, rafales max ${val(max(r,'wind_gusts_10m'),'km/h')}, probabilité de pluie max ${val(max(r,'precipitation_probability'),'%')}. Prévisions ponctuelles, non météo du parcours.`;}
function shorter(part){const n=Math.floor(part.minutes*.65);if(n<15)return {minutes:0,km:[0,0],gain:[0,0],hr:null,blocks:[]};const w=Math.round(n*.2);return {...copy(part),minutes:n,km:null,gain:null,blocks:part.blocks.map((b,i)=>({...b,minutes:i===1?n-2*w:w}))};}
export function review(entry,s,p,hour,now=Date.now(),{departure=false}={}){
 const base=entry?.plan;if(!base||!base.A.minutes)return {kind:'repos',plan:base,reason:'Repos maintenu ; aucune adaptation météo.'};
 if(!s)return {kind:'attente',plan:base,reason:'Renseigner une heure et récupérer la météo. Proposition sportive non confirmable ici.'};
 try{activePoint(p,now);fail(s.point===p&&s.day===entry.date&&s.hour===hour&&s.minutes===base.A.minutes,'Point, heure ou durée modifié : actualiser la météo.');fail(Number.isFinite(s.at)&&now>=s.at&&now-s.at<=MAX_AGE,'Prévision périmée : actualiser.');fail(s.start===startFor(entry.date,hour),'Créneau modifié.');fail(s.start>=now/1000-60,'Heure de départ dépassée : actualiser.');if(departure)fail(s.start<=now/1000+15*60,'Confirmer uniquement dans les 15 minutes avant le départ.');
 const a=assess(s.rows);const message=summary(s);
 if(a.level==='alternative')return {kind:'alternative',plan:base,reason:'Sortie extérieure non confirmable : report ou home trainer à envisager. Aucun programme intérieur créé ici.',avis:a,summary:message};
 if(a.missing||a.level==='incomplet')return {kind:'attente',plan:base,reason:'Prévision incomplète : actualiser, pas de confirmation extérieure.',avis:a,summary:message};
 const plan=copy(base);let kind='maintien';let reason='Aucun seuil météo franchi : programme sportif maintenu, sans garantie de sécurité.';
 if(a.level==='prudence'){
  // Prefer the coach’s existing recovery plan only for substantial exposure. Weak rain signals alone do not change volume.
  const substantial=max(s.rows,'wind_gusts_10m')>=35||max(s.rows,'wind_speed_10m')>=25||max(s.rows,'precipitation_probability')>=70||max(s.rows,'precipitation')>=1||min(s.rows,'apparent_temperature')<=3||max(s.rows,'apparent_temperature')>=30||s.rows.some(r=>r.weather_code===45);
  if(substantial&&['endurance','cadence','expérimentation'].includes(base.type)&&base.B?.minutes>=15&&base.B.minutes<base.A.minutes&&base.B.hr?.[1]<=base.A.hr?.[1]&&base.B.blocks?.length===3&&base.B.blocks.reduce((n,b)=>n+b.minutes,0)===base.B.minutes){kind='reduction';plan.type='récupération';plan.A=copy(base.B);plan.B=shorter(base.B);plan.experiment=null;plan.primary='Récupération météo : terrain facile, abrité, sans accélération.';plan.success='Respecter la durée et la FC de récupération ; renoncer si les conditions se dégradent.';reason='Prudence renforcée : le coach retient son plan de récupération existant, plus court et moins intense.';}
  else{kind='prudence';reason='Prudence : programme maintenu, terrain abrité, effort régulier ; renoncer si chaussée ou visibilité défavorables.';}
 }
 // Metadata in existing validated reasons, no schema migration, no exact coordinates.
 const extra=[message,reason,...a.reasons];fail(plan.reasons.length+extra.length<=40,'Trop de motifs : actualiser le coach.');plan.reasons.push(...extra);
 return {kind,plan,reason,avis:a,summary:message};
 }catch(e){return {kind:'attente',plan:base,reason:e.message};}
}
export function canConfirm(r){return ['maintien','prudence','reduction'].includes(r.kind);}
export function confirmWeather(s,key,entry,snapshot,p,hour,rows,at,shown){const r=review(entry,snapshot,p,hour,+at,{departure:true});fail(canConfirm(r),r.reason);fail(same(r.plan,shown),'Prescription recalculée : vérifier la nouvelle proposition avant de confirmer.');let next=s;try{next=V.revise(s,key,{...entry,plan:r.plan},rows,at);}catch(e){if(e.message!=='Aucune modification de prescription')throw e;}return V.confirmDeparture(next,key,rows,at,true);}
export function maskedReport(entry,r,s,now){return {version:VERSION,date:entry.date,heure:s?.hour??null,position:s?safeReport(s.point,now):null,avis:r.kind,motif:r.reason,initiale:{type:entry.plan.type,minutes:entry.plan.A.minutes,km:entry.plan.A.km,gain:entry.plan.A.gain},proposee:{type:r.plan.type,minutes:r.plan.A.minutes,km:r.plan.A.km,gain:r.plan.A.gain},meteo:r.summary??null,ecrituresFIT:0};}
