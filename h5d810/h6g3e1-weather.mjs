export const VERSION='H6-G3E1';
export const FIELDS=['temperature_2m','apparent_temperature','precipitation_probability','precipitation','weather_code','wind_speed_10m','wind_direction_10m','wind_gusts_10m'];
export const UNITS=['°C','°C','%','mm','wmo code','km/h','°','km/h'];
export const DEFAULT_POINT=Object.freeze({lat:49.15,lon:0.23});
const H=3600;
const finite=Number.isFinite;
export function point(lat,lon){if(!finite(lat)||!finite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)throw Error('Coordonnées invalides.');return {lat:Math.round(lat*100)/100,lon:Math.round(lon*100)/100};}
export function requestURL(p){p=point(p.lat,p.lon);return 'https://api.open-meteo.com/v1/forecast?'+new URLSearchParams({latitude:String(p.lat),longitude:String(p.lon),hourly:FIELDS.join(','),temperature_unit:'celsius',wind_speed_unit:'kmh',precipitation_unit:'mm',timeformat:'unixtime',timezone:'GMT',forecast_days:'7'});}
export function windowCheck(start,minutes,now=Date.now()/1000){if(!finite(start)||!finite(minutes)||!finite(now)||minutes<15||minutes>480||start<now-60||start+minutes*60>now+5*86400)throw Error('Départ futur et durée de 15 à 480 min, dans les cinq prochains jours.');return {start,end:start+minutes*60};}
function valueValid(i,v){if(!finite(v))return false;switch(i){case 0:case 1:return v>=-100&&v<=70;case 2:return v>=0&&v<=100;case 3:return v>=0;case 4:return Number.isInteger(v)&&[0,1,2,3,45,48,51,53,55,56,57,61,63,65,66,67,71,73,75,77,80,81,82,85,86,95,96,99].includes(v);case 5:case 7:return v>=0&&v<=400;case 6:return v>=0&&v<=360;default:return false;}}
export function parseForecast(raw){const h=raw?.hourly,u=raw?.hourly_units;if(raw?.error||!h||!u||!Array.isArray(h.time)||!h.time.length||h.time.length>200||u.time!=='unixtime')throw Error('Réponse météo invalide.');for(let i=0;i<FIELDS.length;i++){const k=FIELDS[i];if(u[k]!==UNITS[i]||!Array.isArray(h[k])||h[k].length!==h.time.length)throw Error('Variable ou unité météo inattendue : '+k);}
return h.time.map((t,j)=>{if(!Number.isInteger(t)||t%H!==0||(j&&t-h.time[j-1]!==H))throw Error('Horodatage horaire incohérent.');const r={time:t};FIELDS.forEach((k,i)=>{const v=h[k][j];r[k]=valueValid(i,v)?v:null;});return r;});}
export function selectWindow(rows,start,minutes,now=Date.now()/1000){const {end}=windowCheck(start,minutes,now);const first=Math.floor(start/H)*H,last=Math.ceil(end/H)*H;const selected=rows.filter(r=>r.time>=first&&r.time<=last);if(selected.length!==(last-first)/H+1||selected[0]?.time!==first||selected.at(-1)?.time!==last)throw Error('Prévision incomplète sur le créneau.');return selected;}
export function compass(d){return finite(d)?['N','NE','E','SE','S','SO','O','NO'][Math.round(d/45)%8]:'—';}
export function assess(rows){const missing=rows.length===0||rows.some(r=>FIELDS.some(k=>r[k]===null||r[k]===undefined));const has=(k,p)=>rows.some(r=>finite(r[k])&&p(r[k]));const reasons=[];let level=0;const add=(l,s)=>{level=Math.max(l,level);reasons.push(s);};
if(has('weather_code',v=>[95,96,99].includes(v)))add(2,'Orage prévu : privilégier le report ou une séance intérieure.');
if(has('weather_code',v=>[48,56,57,66,67,71,73,75,77,85,86].includes(v))||has('temperature_2m',v=>v<=0))add(2,'Gel, neige ou précipitations verglaçantes possibles : vérifier la chaussée, privilégier le report ou l’intérieur.');
if(has('wind_gusts_10m',v=>v>=50)||has('wind_speed_10m',v=>v>=35))add(2,'Vent fort ou rafales marquées : privilégier une alternative intérieure ou le report.');
else if(has('wind_gusts_10m',v=>v>=35)||has('wind_speed_10m',v=>v>=25))add(1,'Vent soutenu : parcours abrité, effort régulier sans chercher à maintenir la vitesse.');
if(has('precipitation',v=>v>=5))add(2,'Pluie horaire importante possible : envisager le report ou l’intérieur.');
else if(has('precipitation',v=>v>0)||has('precipitation_probability',v=>v>=50))add(1,'Pluie possible : anticiper adhérence réduite et visibilité.');
if(has('weather_code',v=>[45,48].includes(v)))add(1,'Brouillard possible : visibilité à vérifier.');
if(has('apparent_temperature',v=>v<=3||v>=30))add(1,'Température ressentie contraignante : adapter équipement, hydratation et effort.');
if(has('temperature_2m',v=>v>=35)||has('apparent_temperature',v=>v>=38))add(2,'Forte chaleur possible : privilégier un créneau plus frais ou le report.');
if(missing)reasons.push('Données manquantes : aucune conclusion favorable ne peut être tirée.');
return {level:level===2?'alternative':missing?'incomplet':level===1?'prudence':'aucun_seuil',reasons,missing};}
export async function fetchForecast(p,{fetcher=globalThis.fetch,signal}={}){const r=await fetcher(requestURL(p),{signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw Error('Service météo indisponible (HTTP '+r.status+').');return parseForecast(await r.json());}
