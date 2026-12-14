// R4-P3 : journal d'association fictif, mémoire uniquement. Aucun effacement de source.
import {fingerprint} from './association.mjs';
const copy=structuredClone,check=(ok,m)=>{if(!ok)throw Error(m)};
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
export async function createLinkRegistry(catalog,{mode,archive=null,trustedHead=null}={}){
 check(mode==='simulation'&&hash(catalog.head),'Registre fictif requis');
 const catalogHead=catalog.head,initial=await fingerprint({schema:'R4-P3-v1',catalogHead});let head=initial,events=[],active=new Map(),busy=false;
 async function replay(entries){let h=initial,last=-1,links=new Map();for(const e of entries){
  check(exact(e,['action','previous','sha256'])&&e.previous===h&&await fingerprint({action:e.action,previous:h})===e.sha256,'Chaîne invalide');const a=e.action;
  check(exact(a,['type','key','at','reason','confirmed'])&&['link','revoke'].includes(a.type)&&hash(a.key)&&Number.isSafeInteger(a.at)&&a.at>=0&&a.at>=last&&typeof a.reason==='string'&&a.reason.trim().length>0&&a.reason.length<=300&&a.confirmed===true,'Confirmation motivée et datée obligatoire');
  const c=catalog.candidate(a.key);check(c,'Candidat absent ou catalogue modifié');
  if(a.type==='link'){check(!links.has(a.key)&&![...links.values()].some(x=>x.binding.sessionId===c.binding.sessionId||x.binding.fileSha256===c.binding.fileSha256),'Séance ou original déjà associé');links.set(a.key,c)}else{check(links.has(a.key),'Lien absent');links.delete(a.key)}
  h=e.sha256;last=a.at;
 }return {h,links};}
 if(archive!==null){const a=copy(archive);check(exact(a,['schema','catalogHead','events','head'])&&a.schema==='R4-P3-v1'&&a.catalogHead===catalogHead&&hash(trustedHead)&&a.head===trustedHead&&Array.isArray(a.events)&&a.events.length<=10000,'Archive ou ancre non confirmée');const r=await replay(a.events);check(r.h===trustedHead,'Ancre non concordante');events=a.events;head=r.h;active=r.links;}
 return Object.freeze({get head(){return head},export:()=>copy({schema:'R4-P3-v1',catalogHead,events,head}),links:()=>copy([...active.values()]),async append(action,expectedHead){check(!busy,'Concurrence refusée');busy=true;try{check(expectedHead===head&&events.length<10000,'Ancre périmée ou limite atteinte');const a=copy(action),e={action:a,previous:head,sha256:await fingerprint({action:a,previous:head})},next=[...events,e],r=await replay(next);events=next;head=r.h;active=r.links;return copy([...active.values()])}finally{busy=false}},report(key){check(active.has(key),'Association non confirmée');return {mode:'simulation',catalogHead,registryHead:head,binding:copy(active.get(key).binding),journalReport:catalog.report(key),fitMetrics:null,officialScore:null,merged:false,activated:false}}});
}
