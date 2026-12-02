import {prepare as previous,zone,pack,unpack,MAX_BYTES} from './h6g3g6c23-map.mjs';
export const VERSION='H6-G3G6.C2.4', MAP_CACHE='cyclocoach-g6c24-cartes-v1', APP_CACHE='cyclocoach-g6c24-page-v1';
// Cache distinct du logiciel et des sauvegardes FIT. Aucune requête HTTP pour les clés locales.
export function mapKey(m,base){return new URL('./__cyclocoach_local_map__?zone='+zone(m).bbox.join(','),base).href;}
export async function saveLocalMap(m,data,base,storage=globalThis.caches){const p=pack(zone(m).bbox,data);unpack(m,p);const body=JSON.stringify(p);if(new TextEncoder().encode(body).length>MAX_BYTES+4096)throw Error('Carte trop volumineuse');const c=await storage.open(MAP_CACHE);await c.put(mapKey(m,base),new Response(body,{headers:{'Content-Type':'application/json'}}));return true;}
export async function readLocalMap(m,base,storage=globalThis.caches){const c=await storage.open(MAP_CACHE),r=await c.match(mapKey(m,base));if(!r)return null;const t=await r.text();if(new TextEncoder().encode(t).length>MAX_BYTES+4096)throw Error('Carte locale trop volumineuse');const p=JSON.parse(t);return {raw:p.data,decoded:unpack(m,p)};}
export async function removeLocalMap(m,base,storage=globalThis.caches){return (await storage.open(MAP_CACHE)).delete(mapKey(m,base));}
export async function permissionState(nav=globalThis.navigator){try{return (await nav.permissions.query({name:'geolocation'})).state;}catch{return 'inconnue';}}
export function buttons(active,available=true){return {startDisabled:active||!available,stopDisabled:!active};}
export function autoAllowed(permission,visible,enabled=true){return permission==='granted'&&visible&&enabled;}
export async function prepare(storage,options={}){const x=await previous(storage,options);x.report.version=VERSION;return x;}
