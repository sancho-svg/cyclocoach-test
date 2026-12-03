import {fetchZone,ENDPOINT} from './h6g3g6c44-map.mjs';
export const BACKUP='https://overpass.private.coffee/api/interpreter';
export const MODES={primary:[ENDPOINT],backup:[BACKUP],auto:[ENDPOINT,BACKUP]};
const transient=new Set([500,502,503,504]);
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
   const controller=new AbortController();let timedOut=false,retryable=false;
   const abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});
   const timer=setTimeout(()=>{timedOut=true;controller.abort();},timeoutMs);
   try{
    onAttempt({endpoint,switched,transport});
    const r=await fetchZone(z,{signal:controller.signal,fetcher:async(_url,opts)=>{
      try{const req=buildRequest(endpoint,opts.body.get('data'),transport,opts.signal);const res=await fetcher(req.url,req.options);retryable=transient.has(res.status);return res;}
      catch(e){retryable=e instanceof TypeError;throw e;}
    }});
    if(signal?.aborted)throw cancelled();if(timedOut)throw Error('Délai serveur dépassé.');
    return {...r,sourceEndpoint:endpoint,sourceTransport:transport};
   }catch(e){if(signal?.aborted)throw cancelled();const failure=Error(new URL(endpoint).hostname+' : '+(timedOut?'délai serveur dépassé':e.message));failure.retryable=timedOut||retryable;throw failure;}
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
 const endpoint=MODES[mode][0], host=new URL(endpoint).hostname;
 const controller=new AbortController();let timedOut=false;
 const abort=()=>controller.abort();if(signal?.aborted)throw cancelled();signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(()=>{timedOut=true;controller.abort();},timeoutMs);
 try{const req=buildRequest(endpoint,'[out:json][timeout:10];node(1);out count;',transport,controller.signal);
 const r=await fetcher(req.url,req.options);if(signal?.aborted)throw cancelled();if(timedOut)throw Error('Délai dépassé.');
 if(!r.ok){await r.body?.cancel();return {host,transport,ok:false,message:'HTTP '+r.status};}
 const reader=r.body?.getReader();if(!reader)throw Error('Réponse non lisible.');let n=0,txt='';const decoder=new TextDecoder();try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>65536)throw Error('Réponse diagnostic trop grande.');txt+=decoder.decode(value,{stream:true});}txt+=decoder.decode();}catch(e){await reader.cancel();throw e;}
 if(signal?.aborted)throw cancelled();if(timedOut)throw Error('Délai dépassé.');const data=JSON.parse(txt);
 if(data.remark||!Array.isArray(data.elements)||!data.elements.some(e=>e.type==='count'))throw Error('Réponse diagnostic inattendue.');
 return {host,transport,ok:true,message:'HTTP '+r.status+' · réponse Overpass lisible'};
 }catch(e){if(signal?.aborted)throw cancelled();return {host,transport,ok:false,message:timedOut?'Délai dépassé':e instanceof TypeError?'Connexion ou CORS non confirmé (Failed to fetch)':e.message};}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
