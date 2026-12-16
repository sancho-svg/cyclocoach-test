// Fixed public tiles; no GPX-derived coordinates. Incomplete collections never become a map.
export const TILES=Object.freeze(['49.02,0.08,49.12,0.22','49.02,0.22,49.12,0.36','49.12,0.08,49.22,0.22','49.12,0.22,49.22,0.36']);
export function tileQuery(i){
 if(!Number.isInteger(i)||i<0||i>=TILES.length)throw Error('invalid-tile');
 return '[out:json][timeout:25];way["highway"~"^(residential|tertiary|secondary|primary|unclassified|living_street|service|cycleway)$"]('+TILES[i]+')->.roads;(.roads;node(w.roads);rel(bw.roads)["type"~"^restriction"];);out body qt;';
}
const canonical=x=>Array.isArray(x)?'['+x.map(canonical).join(',')+']':x!==null&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}':JSON.stringify(x);
export function mergeTiles(parts){
 if(!Array.isArray(parts)||parts.length!==TILES.length||parts.some(p=>!Array.isArray(p)||!p.length))throw Error('tiles-incomplete');
 const map=new Map();
 for(const part of parts)for(const e of part){
  if(!e||!['node','way','relation'].includes(e.type)||!Number.isSafeInteger(e.id))throw Error('invalid-package');
  const k=e.type+':'+e.id,old=map.get(k);
  if(old){if(canonical(old)!==canonical(e))throw Error('tile-conflict');}
  else {map.set(k,e);if(map.size>50000)throw Error('package-limit');}
 }
 return [...map.values()];
}
export function failureCode(e){
 const m=e?.message;
 if(['missing-road-nodes','incomplete-response','no-road-geometry','package-limit','invalid-package','tile-conflict','tiles-incomplete','response-too-large','cache-write-failed','interrupted','invalid-json','timeout','network-error'].includes(m))return m;
 if(typeof m==='string'&&/^http-[1-5][0-9]{2}$/.test(m))return m;
 if(e?.name==='TimeoutError'||e?.name==='AbortError')return 'timeout';
 if(e?.name==='SyntaxError')return 'invalid-json';
 return 'network-error';
}
