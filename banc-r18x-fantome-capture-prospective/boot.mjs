import {setCacheState} from './app.mjs';
const $=id=>document.getElementById(id),status=$('cacheState'),prepare=$('prepareOffline');
const VERSION='R18X-P1',CACHE='cyclocoach-r18x-p1-static-v1',scope=new URL('./',import.meta.url),script=new URL('sw.js',scope).href,endpoint=new URL('__manifest__',scope).href,root=new URL('../',scope);
const supported='serviceWorker'in navigator&&'caches'in globalThis&&globalThis.isSecureContext;
const controlled=()=>navigator.serviceWorker?.controller?.scriptURL===script;
let busy=false,ready=false;
function refresh(){setCacheState({ready,busy,supported})}
async function valid(response,expected){
 if(!response?.ok||response.type==='opaque')return false;
 const bytes=new Uint8Array(await response.arrayBuffer()),prefix=new TextEncoder().encode('blob '+bytes.length+'\0'),all=new Uint8Array(prefix.length+bytes.length);
 all.set(prefix);all.set(bytes,prefix.length);const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',all)),b=>b.toString(16).padStart(2,'0')).join('');return actual===expected;
}
function waitController(){
 if(controlled())return Promise.resolve();
 return new Promise((ok,no)=>{const done=err=>{clearTimeout(timer);navigator.serviceWorker.removeEventListener('controllerchange',on);err?no(err):ok()},on=()=>{if(controlled())done()},timer=setTimeout(()=>done(Error('activation du service worker non confirmée')),25000);navigator.serviceWorker.addEventListener('controllerchange',on);on()});
}
async function getManifest(){
 if(!controlled())throw Error('service worker de cette version absent');
 const response=await fetch(endpoint,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('manifeste du cache indisponible');
 const m=await response.json(),entries=Object.entries(m.assets??{});
 if(m.version!==VERSION||m.cache!==CACHE||entries.length!==21||entries.some(([p,h])=>!/^banc-[a-zA-Z0-9-]+\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(mjs|html)$/.test(p)||!/^[a-f0-9]{40}$/.test(h)))throw Error('manifeste de version divergent');
 for(const p of ['index.html','boot.mjs','app.mjs','recorder.mjs','corroborate.mjs','store.mjs'])if(!Object.hasOwn(m.assets,'banc-r18x-fantome-capture-prospective/'+p))throw Error('manifeste incomplet');
 return entries;
}
async function run(repair){
 if(busy||!supported)return;
 busy=true;ready=false;refresh();status.textContent='Activation du cache public…';
 try{
  if(repair){
   if(!navigator.onLine)throw Error('connexion requise pour préparer');
   await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
   await waitController();
  }
  const entries=await getManifest(),cache=await caches.open(CACHE);
  let checked=0;
  for(const [path,sha] of entries){
   if(!controlled())throw Error('service worker changé');
   const url=new URL(path,root).href;
   status.textContent='Ressources vérifiées : '+checked+' / '+entries.length+' — '+path.split('/').at(-1);
   if(!await valid(await cache.match(url),sha)){
    if(!repair||!navigator.onLine)throw Error('ressource absente ou divergente : '+path.split('/').at(-1));
    const r=await fetch(url,{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(20000)});
    if(!await valid(r.clone(),sha))throw Error('ressource téléchargée divergente : '+path.split('/').at(-1));
    await cache.put(url,r);
    if(!await valid(await cache.match(url),sha))throw Error('écriture du cache non confirmée');
   }
   checked++;
  }
  if(!controlled())throw Error('service worker changé');
  ready=true;status.textContent=checked+' / '+entries.length+' ressources vérifiées. Démarrage hors connexion préparé.';
 }catch(e){ready=false;status.textContent='Préparation non confirmée : '+String(e.message).slice(0,180)}
 finally{busy=false;refresh()}
}
prepare.onclick=()=>{if(!prepare.disabled)run(true)};
if(supported)navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!controlled()){ready=false;refresh()}});

refresh();if(supported&&controlled())run(false);
