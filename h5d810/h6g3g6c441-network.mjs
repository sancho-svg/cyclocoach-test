import {fetchZone,ENDPOINT} from './h6g3g6c44-map.mjs';
export const BACKUP='https://overpass.private.coffee/api/interpreter';
export const MODES={primary:[ENDPOINT],backup:[BACKUP],auto:[ENDPOINT,BACKUP]};
const transient=new Set([500,502,503,504]);
const cancelled=()=>Error('Préparation annulée.');
export function delay(ms,signal){return new Promise((ok,no)=>{if(signal?.aborted)return no(cancelled());let t;const abort=()=>{clearTimeout(t);signal?.removeEventListener('abort',abort);no(cancelled());};t=setTimeout(()=>{signal?.removeEventListener('abort',abort);ok();},ms);signal?.addEventListener('abort',abort,{once:true});});}
export function createDownloader({mode='primary',consent=false,fetcher=globalThis.fetch,wait=delay,timeoutMs=90000,onAttempt=()=>{}}={}){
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
    onAttempt({endpoint,switched});
    const r=await fetchZone(z,{signal:controller.signal,fetcher:async(_url,opts)=>{
      try{const res=await fetcher(endpoint,{...opts,redirect:'error'});retryable=transient.has(res.status);return res;}
      catch(e){retryable=e instanceof TypeError;throw e;}
    }});
    if(signal?.aborted)throw cancelled();if(timedOut)throw Error('Délai serveur dépassé.');
    return {...r,sourceEndpoint:endpoint};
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
