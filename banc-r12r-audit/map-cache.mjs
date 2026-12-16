// Dedicated public-map cache, independent of application service-worker cache.
export const MAX_NETWORK=15*1024*1024,MAX_AGE=7*86400000,CACHE_NAME='cyclocoach-r12r-public-map-v1';
export function inspectPackage(elements){
 if(!Array.isArray(elements)||!elements.length||elements.length>50000)throw Error('package-limit');
 const nodes=new Set(),ids=new Set();let references=0,missing=0;
 for(const x of elements){
  if(!x||!['node','way','relation'].includes(x.type)||!Number.isSafeInteger(x.id)||ids.has(x.type+':'+x.id))throw Error('invalid-package');
  ids.add(x.type+':'+x.id);
  if(x.type==='node'){if(!Number.isFinite(x.lat)||!Number.isFinite(x.lon)||Math.abs(x.lat)>75||Math.abs(x.lon)>180)throw Error('invalid-package');nodes.add(x.id)}
  if(x.type==='way'&&(!Array.isArray(x.nodes)||!x.nodes.every(Number.isSafeInteger)))throw Error('invalid-package');
  if(x.type==='relation'&&(!Array.isArray(x.members)||!x.members.every(m=>m&&Number.isSafeInteger(m.ref)&&['node','way','relation'].includes(m.type))))throw Error('invalid-package');
 }
 for(const x of elements)if(x.type==='way')for(const id of x.nodes){references++;if(!nodes.has(id))missing++}
 return {elements:elements.length,nodes:nodes.size,wayNodeReferences:references,missingNodeReferences:missing};
}
export function parsePackage(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_NETWORK)throw Error('package-limit');
 const p=JSON.parse(text);if(!p||p.remark)throw Error('incomplete-response');
 const stats=inspectPackage(p.elements);
 if(stats.missingNodeReferences>0)throw Error('missing-road-nodes');
 if(!stats.wayNodeReferences)throw Error('no-road-geometry');
 return {elements:p.elements,stats};
}
export const cacheAge=(saved,now)=>Number.isSafeInteger(saved)&&Number.isSafeInteger(now)&&now>=saved&&now-saved<=MAX_AGE;
const digest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),v=>v.toString(16).padStart(2,'0')).join('');
export async function savePublicMap(storage,key,text,now=Date.now()){
 parsePackage(text);
 const c=await storage.open(CACHE_NAME);
 await c.put(key,new Response(text,{headers:{'content-type':'application/json','x-cc-saved':String(now),'x-cc-sha256':await digest(text)}}));
}
export async function readPublicMap(storage,key,now=Date.now()){
 const c=await storage.open(CACHE_NAME),r=await c.match(key);
 if(!r)return {status:'empty'};
 const raw=r.headers.get('x-cc-saved'),saved=Number(raw);
 if(!raw||!cacheAge(saved,now))return {status:'expired'};
 const text=await r.text();
 if(await digest(text)!==r.headers.get('x-cc-sha256'))return {status:'corrupt'};
 try{return {status:'ready',saved,...parsePackage(text)}}catch{return {status:'corrupt'}}
}
