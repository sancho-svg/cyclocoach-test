// Banc F11: périmètre isolé. Pas de repli réseau après installation.
export const hashBytes=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
export function createCachePolicy({scope,entries,name,caches,fetcher}){
 const base=new URL(scope);if(!base.pathname.endsWith('/')||base.search||base.hash)throw Error('scope invalide');
 const assets=new Map();for(const e of entries){if(!/^[a-zA-Z0-9._/-]+$/.test(e.path)||e.path.split('/').some(x=>!x||x==='.'||x==='..')||!Number.isSafeInteger(e.bytes)||e.bytes<=0||!/^[a-f0-9]{64}$/.test(e.sha256))throw Error('manifest invalide');const u=new URL(e.path,base).href;if(assets.has(u))throw Error('doublon');assets.set(u,e);}
 if(!assets.has(new URL('index.html',base).href))throw Error('index absent');
 const mime=p=>p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.css')?'text/css; charset=utf-8':p.endsWith('.mjs')?'text/javascript; charset=utf-8':p.endsWith('.json')?'application/json; charset=utf-8':p.endsWith('.mp3')?'audio/mpeg':'application/octet-stream';
 async function checked(r,e){if(!r||!r.ok||r.status!==200||r.redirected||r.type==='opaque'||r.type==='opaqueredirect')return null;try{const b=await r.arrayBuffer();if(b.byteLength!==e.bytes||await hashBytes(b)!==e.sha256)return null;return new Response(b,{status:200,headers:{'Content-Type':mime(e.path),'X-Content-Type-Options':'nosniff'}});}catch{return null;}}
 async function audit(){const c=await caches.open(name);const keys=await c.keys();const actual=new Set(keys.map(k=>typeof k==='string'?k:k.url));let passed=0;const failures=[];for(const [url,e] of assets){if(await checked(await c.match(url),e))passed++;else failures.push(e.path);}const extra=[...actual].filter(x=>!assets.has(x));return {ok:passed===assets.size&&extra.length===0,passed,total:assets.size,extra,failures};}
 async function install(){// Stage in memory; no deletion of unrelated caches.
  const staged=[];for(const [url,e] of assets){const r=await fetcher(url,{cache:'no-store',redirect:'error',credentials:'same-origin'});const safe=await checked(r,e);if(!safe)throw Error('ressource invalide: '+e.path);staged.push([url,safe]);}
  const c=await caches.open(name);try{for(const [u,r] of staged)await c.put(u,r);const a=await audit();if(!a.ok)throw Error('cache incomplet');return a;}catch(err){await caches.delete(name);throw err;}
 }
 async function serve(request){if(request.method!=='GET')return new Response('Méthode refusée',{status:405});const url=request.url===base.href?new URL('index.html',base).href:request.url;const e=assets.get(url);if(!e)return new Response('Ressource hors catalogue',{status:404});const c=await caches.open(name);const r=await checked(await c.match(url),e);return r??new Response('Cache absent ou invalide',{status:503});}
 return {install,audit,serve};
}
