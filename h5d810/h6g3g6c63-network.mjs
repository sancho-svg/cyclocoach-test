import {queryFor,validateData,MAX_BYTES,ENDPOINT} from './h6g3g6c44-map.mjs';
export const BACKUP='https://overpass.private.coffee/api/interpreter';
export const MODES={primary:[ENDPOINT],backup:[BACKUP],auto:[ENDPOINT,BACKUP]};
const transient=new Set([500,502,503,504]);
// Never show arbitrary server bodies (may contain coordinates or internal paths).
function failure(message,code,retryable=false){const e=Error(message);e.code=code;e.retryable=retryable;return e;}
function classifyText(txt){
 const clean=txt.trimStart();
 if(clean.startsWith('<')){
  const runtime=/runtime\s+error|osm3s_osm_base|Unix_Socket|dispatcher.*(?:unavailable|not running)|no such file or directory/i.test(clean);
  if(runtime)return failure('Erreur interne Overpass : base de données ou service indisponible (réponse XML/HTML).','SERVER_RUNTIME',true);
  return failure('Réponse XML/HTML inattendue ; JSON Overpass attendu.','UNEXPECTED_FORMAT');
 }
 return failure('Réponse JSON invalide ; aucune donnée cartographique acceptée.','INVALID_JSON');
}
function parseOverpass(txt){let raw;try{raw=JSON.parse(txt);}catch{throw classifyText(txt);}
 if(typeof raw?.remark==='string'){
  if(/runtime\s+error|osm3s_osm_base|Unix_Socket|no such file or directory|timed?\s*out|timeout|out of memory/i.test(raw.remark))throw failure('Erreur interne Overpass ou limite serveur atteinte ; réponse incomplète.','SERVER_RUNTIME',true);
  throw failure('Overpass signale une réponse incomplète ; données refusées.','INCOMPLETE');
 }
 return raw;
}
async function readBounded(response,limit){
 const reader=response.body?.getReader();if(!reader)throw failure('Réponse non lisible.','UNREADABLE');
 let bytes=0,txt='';const decoder=new TextDecoder();
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>limit)throw failure('Réponse supérieure à la limite autorisée.','SIZE_LIMIT');txt+=decoder.decode(value,{stream:true});}txt+=decoder.decode();return {txt,bytes};}
 catch(e){try{await reader.cancel();}catch{}throw e;}finally{reader.releaseLock();}
}
async function checkedResponse(response,limit){
 if(!response.ok){try{await response.body?.cancel();}catch{}const status=response.status;
 throw failure('HTTP '+status+(transient.has(status)?' · serveur indisponible ou passerelle en échec.':''),'HTTP_'+status,transient.has(status));}
 const {txt,bytes}=await readBounded(response,limit);return {raw:parseOverpass(txt),bytes};
}
async function fetchZoneC63(z,{fetcher,signal,endpoint,transport}){
 const req=buildRequest(endpoint,queryFor(z),transport,signal);
 let result;try{result=await checkedResponse(await fetcher(req.url,req.options),MAX_BYTES);}catch(e){if(e instanceof TypeError)throw failure('Connexion ou CORS non confirmé','NETWORK',true);throw e;}
 const {raw,bytes}=result;try{validateData(raw);}catch(e){throw failure('Données OSM invalides ou incomplètes ; zone refusée.','INVALID_OSM');}
 return {zoneId:z.id,raw,bytes,receivedAt:new Date().toISOString()};
}
const cancelled=()=>Error('Préparation annulée.');
export function delay(ms,signal){return new Promise((ok,no)=>{if(signal?.aborted)return no(cancelled());let t;const abort=()=>{clearTimeout(t);signal?.removeEventListener('abort',abort);no(cancelled());};t=setTimeout(()=>{signal?.removeEventListener('abort',abort);ok();},ms);signal?.addEventListener('abort',abort,{once:true});});}
export function createDownloader({mode='primary',transport='POST',consent=false,fetcher=globalThis.fetch,wait=delay,timeoutMs=90000,onAttempt=()=>{}}={}){
 if(!['GET','POST'].includes(transport))throw Error('Méthode HTTP invalide.');
 if(!Object.hasOwn(MODES,mode))throw Error('Mode serveur invalide.');
 let active=MODES[mode][0], switched=false;
 return async (z,{signal}={})=>{
  if(!consent)throw Error('Consentement nécessaire avant tout envoi.');
  async function attempt(endpoint){
   if(signal?.aborted)throw cancelled();
   const controller=new AbortController();let timedOut=false;
   const abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});
   const timer=setTimeout(()=>{timedOut=true;controller.abort();},timeoutMs);
   try{
    onAttempt({endpoint,switched,transport});
    const r=await fetchZoneC63(z,{signal:controller.signal,fetcher,endpoint,transport});
    if(signal?.aborted)throw cancelled();if(timedOut)throw Error('Délai serveur dépassé.');
    return {...r,sourceEndpoint:endpoint,sourceTransport:transport};
   }catch(e){if(signal?.aborted)throw cancelled();const failure=Error(new URL(endpoint).hostname+' : '+(timedOut?'délai serveur dépassé':e.message));failure.retryable=timedOut||e.retryable===true;failure.code=timedOut?'TIMEOUT':e.code||'REJECTED';throw failure;}
   finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
  }
  try{return await attempt(active);}catch(e){
   if(mode!=='auto'||switched||!e.retryable||signal?.aborted)throw e;
   await wait(5000,signal);if(signal?.aborted)throw cancelled();active=BACKUP;switched=true;
   try{return await attempt(active);}catch(second){throw Error(e.message+' ; secours : '+second.message);}
  }
 };
}

// The two approved endpoints are the only possible destinations. No custom headers.
export function buildRequest(endpoint,query,transport,signal){
 if(![ENDPOINT,BACKUP].includes(endpoint))throw Error('Serveur non autorisé.');
 if(!['GET','POST'].includes(transport))throw Error('Méthode HTTP invalide.');
 const data=new URLSearchParams({data:query});
 const options={method:transport,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',mode:'cors',signal};
 if(transport==='POST')return {url:endpoint,options:{...options,body:data}};
 const url=new URL(endpoint);url.search=data.toString();return {url:url.href,options};
}
// One deliberately small, fixed query: no coordinates, GPX, or live GPS.
export async function diagnose({mode='primary',transport='POST',consent=false,fetcher=globalThis.fetch,signal,timeoutMs=20000}={}){
 if(!consent)throw Error('Consentement nécessaire avant tout envoi.');
 if(!Object.hasOwn(MODES,mode))throw Error('Mode serveur invalide.');
 if(!['GET','POST'].includes(transport))throw Error('Méthode HTTP invalide.');
 const endpoint=MODES[mode][0], host=new URL(endpoint).hostname;
 const controller=new AbortController();let timedOut=false;
 const abort=()=>controller.abort();if(signal?.aborted)throw cancelled();signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(()=>{timedOut=true;controller.abort();},timeoutMs);
 try{const req=buildRequest(endpoint,'[out:json][timeout:10];node(1);out count;',transport,controller.signal);
 const r=await fetcher(req.url,req.options);if(signal?.aborted)throw cancelled();if(timedOut)throw Error('Délai dépassé.');
 const {raw:data}=await checkedResponse(r,65536);
 if(signal?.aborted)throw cancelled();if(timedOut)throw Error('Délai dépassé.');
 if(!data||data.remark||!Array.isArray(data.elements)||!data.elements.some(e=>e.type==='count'))throw Error('Réponse diagnostic inattendue.');
 return {host,transport,ok:true,message:'HTTP '+r.status+' · réponse Overpass lisible'};
 }catch(e){if(signal?.aborted)throw cancelled();return {host,transport,ok:false,message:timedOut?'Délai dépassé':e instanceof TypeError?'Connexion ou CORS non confirmé (Failed to fetch)':e.message};}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
