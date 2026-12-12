import {point as weatherPoint} from './a22v3--historique--h6g3e1-weather.mjs';
export const VERSION='H6-G3E2';
export const GPS_MAX_AGE=300000;
export const GPS_MAX_ACCURACY=100;
export const OPTIONS=Object.freeze({enableHighAccuracy:true,maximumAge:0,timeout:20000});
function coords(lat,lon){if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)throw Error('Coordonnées invalides.');return Object.freeze({lat,lon});}
function age(timestamp,now){if(!Number.isFinite(timestamp)||!Number.isFinite(now)||timestamp>now+1000||now-timestamp>GPS_MAX_AGE)throw Error('Position trop ancienne ou horodatage invalide. Actualiser la position.');}
export function gpsPoint(raw,now=Date.now()){
 const p=coords(raw?.coords?.latitude,raw?.coords?.longitude);const a=raw?.coords?.accuracy;age(raw?.timestamp,now);
 if(!Number.isFinite(a)||a<=0||a>GPS_MAX_ACCURACY)throw Error('Précision GPS insuffisante (maximum 100 m). Réessayer à découvert ou choisir un départ manuellement.');
 return Object.freeze({...p,source:'gps',accuracy:a,timestamp:raw.timestamp});
}
export function manualPoint(lat,lon,now=Date.now()){if(!Number.isFinite(now))throw Error('Horodatage invalide.');return Object.freeze({...coords(lat,lon),source:'manual',accuracy:null,timestamp:now});}
export function activePoint(p,now=Date.now()){
 if(!p)throw Error('Aucun point de départ confirmé.');coords(p.lat,p.lon);
 if(p.source==='gps'){age(p.timestamp,now);if(!Number.isFinite(p.accuracy)||p.accuracy<=0||p.accuracy>GPS_MAX_ACCURACY)throw Error('Précision GPS insuffisante.');}
 else if(p.source!=='manual'||p.accuracy!==null||!Number.isFinite(p.timestamp)||p.timestamp>now+1000)throw Error('Source de position invalide.');
 return p;
}
export function destinations(p,now=Date.now()){p=activePoint(p,now);const exact=coords(p.lat,p.lon);return Object.freeze({weather:Object.freeze(weatherPoint(p.lat,p.lon)),departure:exact,arrival:exact});}
export function safeReport(p,now=Date.now()){const d=destinations(p,now);return {source:p.source,precisionMetres:p.accuracy===null?null:Math.ceil(p.accuracy),ageSecondes:Math.max(0,Math.round((now-p.timestamp)/1000)),departArriveeIdentiques:d.departure.lat===d.arrival.lat&&d.departure.lon===d.arrival.lon,coordonneesMasquees:true};}
export function requestPosition(geo,{secure=true,now=()=>Date.now(),limit=25000}={}){
 return new Promise((resolve,reject)=>{if(!secure)return reject(Error('Connexion HTTPS nécessaire.'));if(typeof geo?.getCurrentPosition!=='function')return reject(Error('Géolocalisation indisponible dans ce navigateur.'));let finished=false;let timer;const done=(f,v)=>{if(finished)return;finished=true;clearTimeout(timer);f(v);};timer=setTimeout(()=>done(reject,Error('Délai de localisation dépassé. Réessayer ou choisir un départ manuellement.')),limit);
 try{geo.getCurrentPosition(raw=>{try{done(resolve,gpsPoint(raw,now()));}catch(e){done(reject,e);}},e=>done(reject,Error(({1:'Autorisation de localisation refusée. Autoriser dans Chrome ou choisir un départ manuellement.',2:'Position indisponible. Activer la localisation ou choisir un départ manuellement.',3:'Délai GPS dépassé. Réessayer à découvert.'})[e?.code]||'Impossible de déterminer la position.')),OPTIONS);}catch(e){done(reject,Error('Géolocalisation inaccessible. Choisir un départ manuellement.'));}});
}
