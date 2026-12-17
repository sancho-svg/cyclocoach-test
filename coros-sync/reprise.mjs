// R21D2. A legacy pending marker proves a submission was started, not its outcome.
// Require a separate explicit decision before a single replacement request.
import {application,eu,key,pending,validId,identify,callback,metadata,boundedJson} from './prepare.mjs';
export const marker=key+'.replacement.v2';
const tag='R21D2 · EU · ';
const idOkay=x=>typeof x==='string'&&/^[\x21-\x7e]{1,512}$/.test(x);
const flag=(o,k,match)=>!Object.hasOwn(o,k)?'-':match(o[k])?'1':'0';
const only=x=>xs=>Array.isArray(xs)&&xs.length===1&&xs[0]===x;
export function assess(obj){
 if(!obj||typeof obj!=='object'||Array.isArray(obj))return {status:'FORMAT',bits:'-------'};
 // Flag order: client id, no secret, public client method, redirect, scope, grant, response.
 const bits=[
  flag(obj,'client_id',idOkay),
  obj.client_secret==null||obj.client_secret===''?'1':'0',
  flag(obj,'token_endpoint_auth_method',x=>x==='none'),
  flag(obj,'redirect_uris',only(callback)),
  flag(obj,'scope',x=>typeof x==='string'&&x.trim()===application.scope),
  flag(obj,'grant_types',only('authorization_code')),
  flag(obj,'response_types',only('code'))
 ].join('');
 // Keep a public identifier separate from all permission decisions. Never retain
 // credentials or opaque response bodies, even when the response is rejected.
 const candidate=bits[0]==='1'&&bits[1]==='1'&&!obj.error&&!obj.access_token&&!obj.refresh_token&&!obj.id_token&&
   !['client_secret','registration_access_token','registration_client_uri'].some(k=>obj[k]===obj.client_id)
   ?obj.client_id:null;
 const status=!candidate?'BLOQUE':bits.includes('0')?'ECART':
  identify(obj)&&bits[2]==='1'&&bits[3]==='1'?'PRET':'INCOMPLET';
 return {status,bits,...(candidate?{candidate}:{})};
}
const fixed=new Set(['FORMAT','BLOQUE','ECART','PRET','INCOMPLET','INCERTAIN','REFUS','LECTURE','EN-COURS']);
function code(row){
 if(!fixed.has(row?.status)||!/^[-01]{7}$/.test(row.bits)||!Number.isInteger(row.http)||row.http<0||row.http>599)return tag+'STOCKAGE';
 return tag+row.status+' · '+(row.http||'X')+' · '+row.bits;
}
export function local(storage){
 try{
  const saved=storage.getItem(marker);
  if(saved!==null)return {report:code(JSON.parse(saved))};
  const known=storage.getItem(key);
  if(known!==null)return {report:tag+(validId(known)?'DEJA-PRET':'STOCKAGE')};
  const ts=storage.getItem(pending);
  if(!/^\d{13}$/.test(ts||''))return {report:tag+'CONTEXTE'};
  return {canReplace:true};
 }catch{return {report:tag+'STOCKAGE'}}
}
export async function replaceOnce(storage,explicit,request=fetch){
 const before=local(storage);if(!before.canReplace)return before.report;
 if(explicit!==true)return tag+'SANS-ACCORD';
 try{if(!await metadata(request))return tag+'PARAMETRES'}catch{return tag+'DOCUMENTS'}
 const latest=local(storage);if(!latest.canReplace)return latest.report;
 const save=row=>{
  const encoded=JSON.stringify(row);
  storage.setItem(marker,encoded);
  if(storage.getItem(marker)!==encoded)throw Error('storage');
  return code(row);
 };
 const empty={status:'EN-COURS',bits:'-------',http:0};
 try{save(empty)}catch{return tag+'STOCKAGE'}
 let result={...empty,status:'INCERTAIN'};
 try{
  const response=await request(eu+'/connect/register',{
   method:'POST',credentials:'omit',cache:'no-store',mode:'cors',referrerPolicy:'no-referrer',
   redirect:'error',headers:{'Content-Type':'application/json','Accept':'application/json'},
   body:JSON.stringify(application),signal:AbortSignal.timeout(15000)
  });
  const http=response.status;
  result={...empty,status:'REFUS',http};
  if(http===200||http===201){
   result={...empty,status:'LECTURE',http};
   const obj=await boundedJson(response);
   result={...assess(obj),http};
  }
 }catch{/* No error message, response or token in storage or copied text. */}
 try{
  const status=save(result);
  if(result.status==='PRET'&&validId(result.candidate))storage.setItem(key,result.candidate);
  return status;
 }catch{return tag+'STOCKAGE'}
}
