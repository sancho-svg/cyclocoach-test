// R19H : catalogue public non personnalisé, contrôle de fraîcheur uniquement.
// Pas de téléchargement de cartes ni d'autorisation de guidage dans ce banc.
import {PROFILE} from '../banc-r19e-cartes-multizones/policy.mjs';
import {validBox,DEFAULT_MAX_PACK_BYTES} from '../banc-r19e-cartes-multizones/package.mjs';
import {DEFAULT_MAX_BUNDLE} from '../banc-r19g-import-catalogue/bundle.mjs';
export const DAY=86400000, MAX_INDEX_BYTES=1024*1024, MAX_CATALOG_AGE=7*DAY;
const ok=(b,m)=>{if(!b)throw Error(m);};
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,95}$/.test(x);
const sha=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const when=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x.replace('Z','.000Z');
const bytes=(x,max)=>Number.isSafeInteger(x)&&x>0&&x<=max;
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const distinct=xs=>new Set(xs).size===xs.length;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const copy=x=>JSON.parse(JSON.stringify(x));
export function validateIndex(x,now=Date.now()){
 ok(Number.isFinite(now),'invalid-clock');
 ok(exact(x,['schema','profile','generatedAt','groups'])&&x.schema==='cyclocoach-map-update-index-v1'&&x.profile===PROFILE&&when(x.generatedAt)&&Date.parse(x.generatedAt)<=now+300000,'invalid-index');
 ok(Array.isArray(x.groups)&&x.groups.length<=4096,'invalid-groups');
 const groupIds=[],zoneIds=[];
 for(const g of x.groups){
  ok(exact(g,['id','sourceSnapshot','zones','release'])&&id(g.id)&&(g.sourceSnapshot===null||when(g.sourceSnapshot)&&g.sourceSnapshot<=x.generatedAt)&&Array.isArray(g.zones)&&g.zones.length>0&&g.zones.length<=64,'invalid-group');
  groupIds.push(g.id);
  for(const z of g.zones){ok(exact(z,['id','bbox'])&&id(z.id)&&validBox(z.bbox),'invalid-zone');zoneIds.push(z.id);}
  if(g.release===null)continue;
  const r=g.release;
  ok(exact(r,['dataset','source','snapshot','publishedAt','archiveSha256','archiveBytes','packs'])&&id(r.dataset)&&typeof r.source==='string'&&r.source.trim()&&r.source.length<500&&when(r.snapshot)&&when(r.publishedAt)&&r.snapshot<=r.publishedAt&&r.publishedAt<=x.generatedAt&&(g.sourceSnapshot===null||r.snapshot<=g.sourceSnapshot)&&sha(r.archiveSha256)&&bytes(r.archiveBytes,DEFAULT_MAX_BUNDLE)&&Array.isArray(r.packs)&&r.packs.length===g.zones.length,'invalid-release');
  const ids=[];
  for(const p of r.packs){ok(exact(p,['id','sha256','bytes'])&&id(p.id)&&sha(p.sha256)&&bytes(p.bytes,DEFAULT_MAX_PACK_BYTES),'invalid-pack-meta');ids.push(p.id);}
  ok(distinct(ids)&&g.zones.every(z=>ids.includes(z.id))&&r.packs.reduce((n,p)=>n+p.bytes,0)<=DEFAULT_MAX_BUNDLE,'incomplete-release');
 }
 ok(distinct(groupIds)&&distinct(zoneIds),'duplicate-index-id');
 return copy(x);
}
function checkedState(s,now){
 if(s===null)return {index:null,lastSuccess:null,lastAttempt:null,lastOutcome:null};
 ok(exact(s,['index','lastSuccess','lastAttempt','lastOutcome']),'invalid-check-state');
 ok(s.lastAttempt===null||Number.isFinite(s.lastAttempt)&&s.lastAttempt>=0&&s.lastAttempt<=now+300000,'invalid-check-time');
 ok(s.lastSuccess===null||Number.isFinite(s.lastSuccess)&&s.lastSuccess>=0&&s.lastAttempt!==null&&s.lastSuccess<=s.lastAttempt,'invalid-success-time');
 ok([null,'success','error'].includes(s.lastOutcome)&&(s.lastOutcome===null)===(s.lastAttempt===null)&&(s.index===null)===(s.lastSuccess===null)&&(!(s.lastOutcome==='success')||s.lastSuccess===s.lastAttempt),'invalid-check-state');
 if(s.index!==null)validateIndex(s.index,now);
 return copy(s);
}
export function trustedEndpoint(url){
 const u=new URL(url);
 ok((u.protocol==='https:'||(u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname)))&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname.endsWith('/index.json'),'invalid-index-endpoint');
 return u.href;
}
async function readBounded(response,max,signal){
 ok(response.ok&&response.status===200,'index-http-error');
 ok((response.headers.get('content-type')??'').split(';')[0].trim().toLowerCase()==='application/json','invalid-index-content-type');
 const declared=response.headers.get('content-length');
 if(declared!==null)ok(/^\d+$/.test(declared)&&Number(declared)<=max,'index-size-limit');
 ok(response.body,'missing-index-body');const reader=response.body.getReader(),pieces=[];let total=0;
 try{for(;;){ok(!signal.aborted,'index-cancelled');const {value,done}=await reader.read();if(done)break;total+=value.byteLength;ok(total<=max,'index-size-limit');pieces.push(value);}}
 catch(e){await reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
 const all=new Uint8Array(total);let pos=0;for(const p of pieces){all.set(p,pos);pos+=p.byteLength;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(all));
}
export async function fetchIndex(endpoint,{fetcher=globalThis.fetch,now=Date.now(),timeoutMs=15000,maxBytes=MAX_INDEX_BYTES}={}){
 const url=trustedEndpoint(endpoint);
 ok(bytes(timeoutMs,60000)&&bytes(maxBytes,MAX_INDEX_BYTES),'invalid-fetch-limits');
 const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),timeoutMs);
 try{
  const response=await fetcher(url,{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:ac.signal,headers:{Accept:'application/json'}});
  ok(response.url===url&&!response.redirected,'index-redirect');
  const result=validateIndex(await readBounded(response,maxBytes,ac.signal),now);
  ok(now-Date.parse(result.generatedAt)<=MAX_CATALOG_AGE,'index-expired');return result;
 }finally{clearTimeout(timer);}
}
// Store implements read/write and exclusive(fn). No request if consent absent/offline.
export function makeChecker(endpoint,store,{fetcher=globalThis.fetch,clock=Date.now,timeoutMs=15000}={}){
 const url=trustedEndpoint(endpoint);
 const read=async now=>checkedState(await store.read(),now);
 return {
  async state(){return read(clock());},
  async check({consent=false,online=false,manual=false}={}){
   if(consent!==true||online!==true)return {outcome:consent!==true?'consent-required':'offline',state:await read(clock()),networkUsed:false};
   return store.exclusive(async()=>{
    const now=clock(),state=await read(now);
    if(!manual&&state.lastAttempt!==null&&now-state.lastAttempt<DAY)return {outcome:'throttled',state,networkUsed:false};
    try{
     const index=await fetchIndex(url,{fetcher,now,timeoutMs});
     if(state.index!==null){
      ok(index.generatedAt>=state.index.generatedAt,'index-rollback');
      if(index.generatedAt===state.index.generatedAt)ok(same(index,state.index),'index-revision-conflict');
     }
     const next={index,lastSuccess:now,lastAttempt:now,lastOutcome:'success'};await store.write(next);
     return {outcome:'success',state:next,networkUsed:true};
    }catch(e){
     const next={...state,lastAttempt:now,lastOutcome:'error'};await store.write(next);
     return {outcome:'error',state:next,networkUsed:true,error:String(e?.message??e).slice(0,200)};
    }
   });
  }
 };
}
// Classification uses real installed R19G metadata. No route or download action here.
export function classify(state,installed,{now=Date.now(),online=false}={}){
 const s=checkedState(state,now);
 ok(Array.isArray(installed)&&distinct(installed.map(m=>m.id))&&installed.every(m=>id(m.id)&&sha(m.sha256)&&when(m.snapshot)&&id(m.dataset)&&typeof m.source==='string'&&validBox(m.bbox)&&m.profile===PROFILE&&bytes(m.bytes,DEFAULT_MAX_PACK_BYTES)),'invalid-local-catalog');
 const local=new Map(installed.map(m=>[m.id,m])),seen=new Set(),zones=[],groups=[];
 const recent=online===true&&s.lastOutcome==='success'&&s.lastSuccess!==null&&now>=s.lastSuccess&&now-s.lastSuccess<DAY&&s.index!==null&&now-Date.parse(s.index.generatedAt)<=MAX_CATALOG_AGE;
 for(const g of s.index?.groups??[]){
  const r=g.release,items=g.zones.map(z=>{
   seen.add(z.id);const m=local.get(z.id),p=r?.packs.find(p=>p.id===z.id);
   let status;
   if(!m)status=r?'not-installed':'source-only';
   else if(!same(m.bbox,z.bbox))status='incompatible';
   else if(!r)status=g.sourceSnapshot!==null&&g.sourceSnapshot>m.snapshot?'source-newer-no-release':'no-release';
   else if(m.snapshot>r.snapshot)status='local-newer';
   else if(m.sha256===p.sha256)status=m.snapshot===r.snapshot&&m.dataset===r.dataset&&m.source===r.source&&m.bytes===p.bytes?'up-to-date':'incompatible';
   else status='update-available';
   return {id:z.id,installed:!!m,localSnapshot:m?.snapshot??null,sourceSnapshot:g.sourceSnapshot,releaseSnapshot:r?.snapshot??null,sourceNewerThanRelease:!!r&&g.sourceSnapshot!==null&&g.sourceSnapshot>r.snapshot,status:recent?status:'verification-unavailable',lastKnownStatus:status};
  });
  const blocked=items.some(z=>['incompatible','local-newer'].includes(z.lastKnownStatus));
  // Complete group is a single future download; never propose replacing only one member.
  const offer=recent&&!!r&&!blocked&&items.some(z=>z.lastKnownStatus==='update-available')&&items.every(z=>['up-to-date','update-available','not-installed'].includes(z.lastKnownStatus));
  groups.push({id:g.id,updateReady:offer,archiveBytes:r?.archiveBytes??null,requiresAdditionalZones:items.filter(z=>!z.installed).map(z=>z.id),blocked,sourceNewerThanRelease:items.some(z=>z.sourceNewerThanRelease)});
  zones.push(...items.map(z=>({...z,groupUpdateReady:offer})));
 }
 for(const m of installed)if(!seen.has(m.id))zones.push({id:m.id,installed:true,localSnapshot:m.snapshot,sourceSnapshot:null,releaseSnapshot:null,status:recent?'not-indexed':'verification-unavailable',lastKnownStatus:'not-indexed',groupUpdateReady:false});
 return {recent,lastSuccess:s.lastSuccess,lastAttempt:s.lastAttempt,zones,groups,networkUsed:false,sourceAuthenticityProven:false,downloadPerformed:false,routingAuthorized:false};
}
