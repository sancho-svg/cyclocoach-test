// R11D: diagnostic de transport borné, sans URL, texte reçu ou valeur personnelle exportés.
import {queryFor,normalizeMetadata} from '../banc-r11a-recherche/research.mjs';
const CODES=new Set(['not-authorized','invalid-input','network-or-cors','http','mime','size','stream','encoding','json','schema','timeout','cancelled','inactive','unknown']);
class Failure extends Error{constructor(code,status=null){super(code);this.code=code;this.status=status}}
const require=(ok,code,status=null)=>{if(!ok)throw new Failure(code,status)};
export function failureInfo(e){return {code:e instanceof Failure&&CODES.has(e.code)?e.code:'unknown',httpStatus:e instanceof Failure&&Number.isInteger(e.status)&&e.status>=100&&e.status<=599?e.status:null}}
export async function discoverDetailed({topic,consent,online,year},{fetcher=globalThis.fetch,active=()=>true,signal,timeoutMs=25000}={}){
 require(consent===true&&online===true&&active()&&!signal?.aborted,'not-authorized');
 require(Number.isSafeInteger(year)&&year>=1900&&year<=2200&&Number.isSafeInteger(timeoutMs)&&timeoutMs>=1&&timeoutMs<=25000,'invalid-input');
 let url;try{url=queryFor(topic)}catch{throw new Failure('invalid-input')}
 require(typeof fetcher==='function','invalid-input');
 const started=Date.now(),ctl=new AbortController();let timed=false;
 const cancel=()=>ctl.abort(),timer=setTimeout(()=>{timed=true;cancel()},timeoutMs);
 signal?.addEventListener('abort',cancel,{once:true});
 const guard=()=>{require(!timed,'timeout');require(!signal?.aborted&&!ctl.signal.aborted,'cancelled');require(active(),'inactive')};
 let response,status=null,stage='network-or-cors';
 try{
  guard();response=await fetcher(url,{method:'GET',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:ctl.signal,headers:{Accept:'application/json'}});guard();
  status=Number.isInteger(response?.status)&&response.status>=100&&response.status<=599?response.status:null;
  require(response?.ok===true,'http',status);
  require(typeof response.headers?.get==='function'&&/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')??''),'mime',status);
  const limit=512*1024,h=response.headers.get('content-length');
  require(h===null||/^\d+$/.test(h)&&Number(h)<=limit,'size',status);
  require(typeof response.body?.getReader==='function','stream',status);
  const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text='';
  try{
   for(;;){stage='stream';const x=await reader.read();guard();if(x.done)break;require(x.value instanceof Uint8Array,'stream',status);size+=x.value.length;require(size<=limit,'size',status);stage='encoding';text+=decoder.decode(x.value,{stream:true})}
   stage='encoding';text+=decoder.decode();
  }finally{try{reader.cancel().catch(()=>{})}catch{}try{reader.releaseLock()}catch{}}
  guard();stage='json';const raw=JSON.parse(text);stage='schema';const p=normalizeMetadata(raw,year);guard();
  return {page:{...p,topic,personalDataIncludedInQuery:false},transport:{code:'success',httpStatus:status,elapsedMs:Math.max(0,Date.now()-started),bytes:size}};
 }catch(e){if(timed)throw new Failure('timeout',status);if(signal?.aborted||ctl.signal.aborted)throw new Failure('cancelled',status);if(!active())throw new Failure('inactive',status);if(e instanceof Failure)throw e;throw new Failure(stage,status)}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
}
