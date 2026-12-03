export const MAX_BYTES=20*1024*1024, MAX_POINTS=100000;
const NS=new Set(['','http://www.topografix.com/GPX/1/0','http://www.topografix.com/GPX/1/1']);
const children=(e,n)=>Array.from(e.children).filter(x=>x.localName===n && x.namespaceURI===e.namespaceURI);
function number(s){if(typeof s!=='string'||!s.trim()||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s.trim()))return null;const v=Number(s);return Number.isFinite(v)?v:null;}
export function metres(a,b){const r=Math.PI/180, dlat=(b.lat-a.lat)*r,dlon=(b.lon-a.lon)*r;const h=Math.sin(dlat/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dlon/2)**2;return 12742000*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));}
export function parseGPX(bytes){
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>MAX_BYTES)throw Error('Fichier vide ou supérieur à 20 Mio.');
 let xml;try{xml=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('Encodage UTF-8 requis pour ce prototype.');}
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Déclarations DTD et entités interdites.');
 const enc=xml.match(/^\s*<\?xml\s+[^?]*encoding\s*=\s*(['"])(.*?)\1/i);if(enc&&!/^utf-8$/i.test(enc[2]))throw Error('Encodage UTF-8 requis pour ce prototype.');
 const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement;
 if(doc.getElementsByTagNameNS('*','parsererror').length||root.localName!=='gpx'||!NS.has(root.namespaceURI||''))throw Error('XML GPX invalide.');
 const version=root.getAttribute('version');if(version&&!['1.0','1.1'].includes(version))throw Error('Version GPX non prise en charge.');
 if((root.namespaceURI||'').endsWith('/1/0')&&version==='1.1'||(root.namespaceURI||'').endsWith('/1/1')&&version==='1.0')throw Error('Version et espace de noms GPX incohérents.');
 const tracks=children(root,'trk'),routes=children(root,'rte');let count=0;
 function points(parent,tag){return children(parent,tag).map(e=>{if(++count>MAX_POINTS)throw Error('Plus de 100 000 points.');const lat=number(e.getAttribute('lat')),lon=number(e.getAttribute('lon'));if(lat===null||lon===null||Math.abs(lat)>90||Math.abs(lon)>180)throw Error('Coordonnée GPX invalide.');const ele=number(children(e,'ele')[0]?.textContent);return {lat,lon,ele};});}
 const readName=e=>children(e,'name')[0]?.textContent.trim().slice(0,250)||'';
 const items=[];for(const t of tracks){const segs=children(t,'trkseg').map(s=>points(s,'trkpt'));items.push({type:'trace',name:readName(t),segments:segs});}
 for(const t of routes){items.push({type:'itineraire',name:readName(t),segments:[points(t,'rtept')]});}
 if(!items.some(x=>x.segments.some(s=>s.length>=2&&s.some((p,i)=>i>0&&metres(s[i-1],p)>0))))throw Error('Aucun tracé ou itinéraire exploitable.');
 return {version:version||'non renseignée',items,pointCount:count};
}
export function summary(item){let distance=0,altitudePoints=0,points=0,known=0;for(const seg of item.segments){for(let i=0;i<seg.length;i++){points++;if(seg[i].ele!==null)altitudePoints++;if(i){const d=metres(seg[i-1],seg[i]);distance+=d;if(seg[i].ele!==null&&seg[i-1].ele!==null)known+=d;}}}return {points,segments:item.segments.length,distanceMetres:distance,altitudePoints,couvertureAltitude:distance?known/distance:0,interpretation:item.type==='itineraire'?'distance géométrique entre points, pas distance routée':'distance géométrique du tracé',navigationValidee:false};}
export const DB_NAME='CycloCoach-GPX-C41-parcours';
const testPrefix='CycloCoach-GPX-C41-test-';
function allowedDB(name){if(name!==DB_NAME&&!name.startsWith(testPrefix))throw Error('Base GPX non autorisée.');return name;}
function openDB(dbName){allowedDB(dbName);return new Promise((ok,no)=>{const r=indexedDB.open(dbName,1);r.onupgradeneeded=()=>r.result.createObjectStore('gpx',{keyPath:'id'});let failed=false;r.onsuccess=()=>{const d=r.result;d.onversionchange=()=>d.close();if(failed)d.close();else ok(d);};r.onerror=()=>no(r.error);r.onblocked=()=>{failed=true;no(Error('Base locale bloquée.'));};});}
export async function saveGPX(file,dbName=DB_NAME){if(file.size>MAX_BYTES)throw Error('Fichier trop volumineux.');const bytes=new Uint8Array(await file.arrayBuffer());const parsed=parseGPX(bytes);if(!globalThis.crypto?.subtle)throw Error('Contexte sécurisé nécessaire pour enregistrer.');const digest=await crypto.subtle.digest('SHA-256',bytes);const id=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');const db=await openDB(dbName);try{return await new Promise((ok,no)=>{const tx=db.transaction('gpx','readwrite'),s=tx.objectStore('gpx'),r=s.get(id);let duplicate=false;r.onsuccess=()=>{duplicate=!!r.result;if(!duplicate)s.add({id,name:file.name,original:new Blob([bytes],{type:'application/gpx+xml'}),parsed,created:new Date().toISOString()});};tx.oncomplete=()=>ok({id,duplicate,parsed});tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error||Error('Enregistrement annulé.'));});}finally{db.close();}}
export async function listGPX(dbName=DB_NAME){const db=await openDB(dbName);try{return await new Promise((ok,no)=>{const tx=db.transaction('gpx','readonly'),r=tx.objectStore('gpx').getAll();tx.oncomplete=()=>ok(r.result);tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error||Error('Lecture annulée.'));});}finally{db.close();}}

export async function clearTestDB(name){if(!name.startsWith(testPrefix))throw Error('Suppression interdite.');await new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);const timer=setTimeout(()=>no(Error('Nettoyage temporaire non confirmé après 8 s.')),8000);r.onsuccess=()=>{clearTimeout(timer);ok();};r.onerror=()=>{clearTimeout(timer);no(r.error);};r.onblocked=()=>{/* attendre la fermeture des connexions ; aucune autre base touchée */};});}
