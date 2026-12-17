import {metadata,eu,callback,resource,key} from './prepare.mjs';
import {eligible} from './controle.mjs';
import {inspectOnce} from './catalogue.mjs';
export const slot=key+'.r21f.temporary';
const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const digest=async s=>encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))));
const isNonce=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{43}$/.test(x);
export const idle=status=>({status,cleanup:'SANS-ECHANGE'});
export async function startTemporary(local,session,allow,request=fetch,now=Date.now()){
 if(allow!==true)return idle('ANNULE');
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
  const data=JSON.stringify({hash:await digest(state),binding:await digest(id),verifier,created:now});
  session.setItem(slot,data);
  if(session.getItem(slot)!==data)return idle('STOCKAGE');
  return {url:url.href};
 }catch{return idle('STOCKAGE')}
}
export async function finishTemporary(local,session,query,fragment,request=fetch,now=Date.now()){
 let grant;
 try{
  const raw=session.getItem(slot);session.removeItem(slot);
  if(!raw||session.getItem(slot)!==null)return idle('SESSION');
  const c=JSON.parse(raw);
  if(!Number.isSafeInteger(c?.created)||now<c.created||now-c.created>600000)return idle('EXPIRE');
  const id=eligible(local);
  if(!id||c.binding!==await digest(id)||!isNonce(c.verifier))return idle('CONTEXTE');
  if(query||!fragment?.startsWith('#')||fragment.length>8192)return idle('FORMAT-RETOUR');
  const p=new URLSearchParams(fragment.slice(1));
  if(!isNonce(p.get('state'))||p.getAll('state').length!==1||await digest(p.get('state'))!==c.hash)return idle('ETAT');
  if(p.has('iss')&&(p.getAll('iss').length!==1||![eu,eu+'/'].includes(p.get('iss'))))return idle('ORIGINE');
  if(['id_token','access_token','refresh_token'].some(k=>p.has(k)))return idle('INATTENDU');
  if(p.has('error')){
   if(p.has('code')||p.getAll('error').length!==1)return idle('RETOUR-MIXTE');
   const name=p.get('error');return idle(name==='access_denied'?'REFUS':name==='invalid_scope'?'PERMISSION':'REJET');
  }
  if(p.has('scope')&&(p.getAll('scope').length!==1||p.get('scope')!=='mcp.tools'))return idle('PERMISSION');
  if(p.getAll('code').length!==1||!/^[\x21-\x7E]{1,4096}$/.test(p.get('code')||''))return idle('CODE-ABSENT');
  grant={id,verifier:c.verifier,code:p.get('code'),redirect:callback};
 }catch{return idle('SESSION')}
 return inspectOnce(grant,request);
}
