import {declared} from './routing.mjs';
// Fixed public documents only. No cookies, account, redirect, access token or registration.
export const origin='https://mcp.coros.com';
export const resource=origin+'/mcp';
export const docs=['/.well-known/oauth-protected-resource/mcp',
 '/.well-known/oauth-protected-resource','/.well-known/oauth-authorization-server'];
const exact=(s,base)=>s===base||s===base+'/';
function local(url){
 try{const u=new URL(url);return u.origin===origin&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname!=='/'}
 catch{return false}
}
const has=(array,value)=>Array.isArray(array)&&array.includes(value);
export function capability(path,j){
 if(!docs.includes(path)||!j||typeof j!=='object'||Array.isArray(j))return {valid:false};
 if(path!==docs[2]){
  return {valid:true,resource:exact(j.resource,resource)?'mcp':exact(j.resource,origin)?'root':'other',
   issuer:Array.isArray(j.authorization_servers)&&j.authorization_servers.some(s=>exact(s,origin))};
 }
 return {valid:true,issuer:exact(j.issuer,origin),authorization:local(j.authorization_endpoint),
  token:local(j.token_endpoint),registration:local(j.registration_endpoint),
  publicClient:has(j.token_endpoint_auth_methods_supported,'none'),
  declaresAuth:Array.isArray(j.token_endpoint_auth_methods_supported),
  code:has(j.response_types_supported,'code'),pkce:has(j.code_challenge_methods_supported,'S256'),
  metadataDocument:j.client_id_metadata_document_supported===true,
  refresh:has(j.grant_types_supported,'refresh_token'),revocation:local(j.revocation_endpoint)};
}
export function decision(results){
 const rs=results.find(r=>r.path!==docs[2]&&docs.includes(r.path)&&r.status===200&&r.info?.valid);
 const as=results.find(r=>r.path===docs[2]&&r.status===200&&r.info?.valid)?.info;
 const reasons=[];
 if(!rs?.info.issuer||rs.info.resource!=='mcp')reasons.push('check-resource');
 if(!as?.issuer||!as.authorization||!as.token||!as.code)reasons.push('check-issuer');
 if(!as?.pkce)reasons.push('check-pkce');
 if(!as?.publicClient)reasons.push('check-public-client');
 if(!as?.metadataDocument&&!as?.registration)reasons.push('check-client-id');
 return {reasons,metadataCandidate:!reasons.length,loginEnabled:false};
}
export async function readPublic(path,request=fetch,headers={}){
 if(!docs.includes(path))throw Error('unknown-document');
 try{
  const res=await request(origin+path,{method:'GET',mode:'cors',credentials:'omit',
   referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(10000),headers});
  const result={path,status:res.status};
  if(!res.ok)return result;
  const reader=res.body.getReader(),decoder=new TextDecoder();let raw='',length=0;
  try{
   while(true){
    const {value,done}=await reader.read();if(done)break;
    length+=value.byteLength;if(length>65536){await reader.cancel();return {...result,error:'size'}}
    raw+=decoder.decode(value,{stream:true});
   }
   raw+=decoder.decode();const j=JSON.parse(raw);return {...result,info:capability(path,j),routing:declared(j)};
  }catch{return {...result,error:'invalid'}}
 }catch{return {path,status:null,error:'unavailable'}}
}
