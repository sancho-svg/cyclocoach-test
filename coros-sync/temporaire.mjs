import {metadata,eu,callback,resource,key} from './prepare.mjs';
import {eligible} from './controle.mjs';
import {inspectOnce} from './catalogue.mjs?v=21l';
export const rideSlot=key+'.r21g.onefit';
export const slot=key+'.r21f.temporary';
export const localSlot=key+'.r21f2.temporary';
const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const digest=async s=>encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))));
const isNonce=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{43}$/.test(x);
export const idle=status=>({status,cleanup:'SANS-ECHANGE'});
export async function startTemporary(local,session,allow,request=fetch,now=Date.now(),protectedReturn=false,day=null,reference=null,range=null){
 const listing=range!==null;
 const missing=allow==='READ-LATEST-UNMATCHED';
 if(missing&&!listing)return idle('ACCORD');
 if(listing){
  if((!missing&&allow!=='READ-WEEK-ONLY')||day!==null||reference!==null||protectedReturn!==true)return idle('ACCORD');
  const {week}=await import('./semaine.mjs');
  if(JSON.stringify(range)!==JSON.stringify(week(now)))return idle('PERIODE');
  range=week(now);
 }
 const indoor=reference!==null;
 if(indoor&&(!day||typeof reference!=='string'||!/^([a-f0-9]{64}|none)$/.test(reference)))return idle('ACCORD');
 const ride=day!==null;
 const target=ride?rideSlot:protectedReturn===true?localSlot:slot;
 if(ride&&(allow!==(indoor?'READ-INDOOR-TEST':'READ-ONE-FIT')||protectedReturn!==true||!(await import('./sortie.mjs?v=21h')).dayOK(day,now)))return idle('ACCORD');
 if(!listing&&!ride&&allow!==true)return idle('ANNULE');
 const id=eligible(local);
 if(!id)return idle('CONTEXTE');
 try{
  const meta=await metadata(request);
  if(!meta?.revocation_endpoint_auth_methods_supported?.includes('none'))return idle('PARAMETRES');
 }catch{return idle('DOCUMENTS')}
 try{
  if(id!==eligible(local))return idle('CONTEXTE');
  const verifier=random(),state=random();
  const url=new URL(eu+'/oauth2/authorize');
  url.search=new URLSearchParams({client_id:id,redirect_uri:callback,response_type:'code',response_mode:'fragment',
   resource,scope:'mcp.tools',state,code_challenge:await digest(verifier),code_challenge_method:'S256'}).toString();
  if(protectedReturn===true)url.searchParams.delete('response_mode');
  const data=JSON.stringify({hash:await digest(listing?state+(missing?'|one-missing|':'|list-only|')+range.first+'|'+range.last:ride?state+'|one-fit|'+day+(reference===null?'':'|indoor|'+reference):state),binding:await digest(id),verifier,created:now,...(ride?{day}:{}),...(indoor?{reference}:{}),...(listing?{range}:{}),...(missing?{missing:true}:{})});
  session.setItem(target,data);
  if(session.getItem(target)!==data)return idle('STOCKAGE');
  return {url:url.href};
 }catch{return idle('STOCKAGE')}
}
export async function finishTemporary(local,session,query,fragment,request=fetch,now=Date.now(),mode=null,ride=false){
 const v2=mode!==null,target=ride?rideSlot:v2?localSlot:slot;
 let day=null,reference=null,range=null,missing=false;
 let grant;
 try{
  const raw=session.getItem(target);session.removeItem(target);
  if(!raw||session.getItem(target)!==null)return idle('SESSION');
  const c=JSON.parse(raw);
  if(!Number.isSafeInteger(c?.created)||now<c.created||now-c.created>600000)return idle('EXPIRE');
  const id=eligible(local);
  if(!id||c.binding!==await digest(id)||!isNonce(c.verifier))return idle('CONTEXTE');
  if('missing' in c){
   if(c.missing!==true||!('range' in c))return idle('ETAT');
   missing=true;
  }
  if('range' in c){
   if(mode!=='local'||ride||'reference' in c||'day' in c)return idle('PROTECTION');
   const {week}=await import('./semaine.mjs');
   range=week(now);
   if(JSON.stringify(c.range)!==JSON.stringify(range))return idle('PERIODE');
  }
  if(ride){
   if(mode!=='local')return idle('PROTECTION');
   if(!(await import('./sortie.mjs?v=21h')).dayOK(c.day,now))return idle('DATE');
   day=c.day;
   if('reference' in c){
    if(typeof c.reference!=='string'||!/^([a-f0-9]{64}|none)$/.test(c.reference))return idle('ETAT');
    reference=c.reference;
   }
  }
  if(!v2&&(query||!fragment?.startsWith('#')||fragment.length>8192))return idle('FORMAT-RETOUR');
  if(v2){
   if(!query&&!fragment)return idle('VIDE');
   if(query&&fragment)return idle('DEUX-FORMATS');
   if((query||fragment).length>8192)return idle('TROP-LONG');
   if(query&&mode!=='local')return idle('PROTECTION');
   if(query&&!query.startsWith('?')||fragment&&!fragment.startsWith('#'))return idle('FORMAT-RETOUR');
  }
  const p=new URLSearchParams((query||fragment).slice(1));
  if(!isNonce(p.get('state'))||p.getAll('state').length!==1||await digest(range?p.get('state')+(missing?'|one-missing|':'|list-only|')+range.first+'|'+range.last:ride?p.get('state')+'|one-fit|'+day+(reference===null?'':'|indoor|'+reference):p.get('state'))!==c.hash)return idle('ETAT');
  if(p.has('iss')&&(p.getAll('iss').length!==1||![eu,eu+'/'].includes(p.get('iss'))))return idle('ORIGINE');
  if(['id_token','access_token','refresh_token'].some(k=>p.has(k)))return idle('INATTENDU');
  if(p.has('error')){
   if((p.has('code')&&(!v2||p.get('code')!==''||p.getAll('code').length!==1))||p.getAll('error').length!==1)return idle('RETOUR-MIXTE');
   const name=p.get('error');return idle(name==='access_denied'?'REFUS':name==='invalid_scope'?'PERMISSION':'REJET');
  }
  if(v2&&p.has('error_description'))return idle('RETOUR-MIXTE');
  if(p.has('scope')&&(p.getAll('scope').length!==1||p.get('scope')!=='mcp.tools'))return idle('PERMISSION');
  if(p.getAll('code').length!==1||!/^[\x21-\x7E]{1,4096}$/.test(p.get('code')||''))return idle('CODE-ABSENT');
  grant={id,verifier:c.verifier,code:p.get('code'),redirect:callback};
 }catch{return idle('SESSION')}
 const answer=await inspectOnce(grant,request,day,reference!==null,range,missing);
 return reference===null?answer:{...answer,indoor:true,reference};
}
