// R21E: consent-screen/denial round trip only. No registration, code exchange or API call.
import {eu,key,callback,resource,validId,metadata} from './prepare.mjs';
export const slot=key+'.r21e.denial';
const saved=key+'.replacement.v2';
const ttl=600000;
const enc=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const random=()=>enc(crypto.getRandomValues(new Uint8Array(32)));
async function digest(s){return enc(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))))}

export function eligible(storage){
 try{
  const v=JSON.parse(storage.getItem(saved));
  return v?.status==='ECART'&&v.http===201&&v.bits==='111100-'&&validId(v.candidate)&&
    storage.getItem(key)===null?v.candidate:null;
 }catch{return null}
}

// R21E is retired. Keep fixture coverage without allowing browser initiation.
export async function begin(local,session,explicit,request,now=Date.now()){
 if(typeof window!=='undefined'||typeof request!=='function')return {status:'TERMINE'};
 if(explicit!==true)return {status:'ANNULE'};
 const id=eligible(local);
 if(!id)return {status:'CONTEXTE'};
 try{
  if(!await metadata(request))return {status:'PARAMETRES'};
 }catch{return {status:'DOCUMENTS'}}
 try{
  if(eligible(local)!==id)return {status:'CONTEXTE'};
  // Deliberately discard the PKCE verifier. R21E must never redeem a code.
  const challenge=await digest(random()),state=random();
  const data=JSON.stringify({digest:await digest(state),created:now});
  session.setItem(slot,data);
  if(session.getItem(slot)!==data)return {status:'STOCKAGE'};
  const url=new URL(eu+'/oauth2/authorize');
  url.search=new URLSearchParams({client_id:id,redirect_uri:callback,response_type:'code',
    response_mode:'fragment',scope:'mcp.tools',resource,state,code_challenge:challenge,
    code_challenge_method:'S256'}).toString();
  return {url:url.href};
 }catch{return {status:'STOCKAGE'}}
}
const labels=new Map([['access_denied','REFUS'],['invalid_scope','PERMISSION'],
 ['invalid_request','REQUETE'],['unauthorized_client','CLIENT'],['invalid_client','CLIENT'],
 ['unsupported_response_type','TYPE'],['unsupported_response_mode','MODE'],
 ['temporarily_unavailable','INDISPONIBLE'],['server_error','SERVEUR'],
 ['login_required','IDENTIFICATION'],['consent_required','CONSENTEMENT']]);

export async function readReturn(session,query,fragment,now=Date.now()){
 try{
  const item=session.getItem(slot);session.removeItem(slot);
  if(!item)return 'SESSION';
  const record=JSON.parse(item);
  if(!Number.isSafeInteger(record?.created)||!Number.isSafeInteger(now)||
    now<record.created||now-record.created>ttl)return 'EXPIRE';
  if((!!query===!!fragment)||(query||fragment).length>8192)return 'FORMAT';
  const p=new URLSearchParams((query||fragment).slice(1));
  if(p.getAll('state').length!==1||!/^[a-zA-Z0-9_-]{43}$/.test(p.get('state'))||
    await digest(p.get('state'))!==record.digest)return 'ETAT';
  if(p.has('iss')&&(p.getAll('iss').length!==1||![eu,eu+'/'].includes(p.get('iss'))))return 'ORIGINE';
  if(['code','access_token','refresh_token','id_token'].some(k=>p.has(k)))return 'RETOUR-IGNORE';
  if(p.getAll('error').length!==1)return 'FORMAT';
  return labels.get(p.get('error'))??'AUTRE';
 }catch{return 'SESSION'}
}
