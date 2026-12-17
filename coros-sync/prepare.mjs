// Public client preparation. This module has no account or credential API.
export const home='https://sancho-svg.github.io/cyclocoach-test/coros-sync/';
export const callback=home+'retour.html';
export const eu='https://mcpeu.coros.com';
export const resource=eu+'/mcp';
export const application={
 client_name:'CycloCoach AI',redirect_uris:[callback],grant_types:['authorization_code'],
 response_types:['code'],token_endpoint_auth_method:'none',scope:'mcp.tools'
};
export const key='cyclocoach.coros.eu.client.v1';
export const pending=key+'.started';
const has=(x,y)=>Array.isArray(x)&&x.includes(y);
const one=(x,y)=>has(x,y)&&x.length===1;
export const validId=x=>typeof x==='string'&&/^[A-Za-z0-9._~-]{1,256}$/.test(x);
export function accepts(meta,rs){
 return [eu,eu+'/'].includes(meta?.issuer)&&rs?.resource===resource&&one(rs.authorization_servers,meta.issuer)&&
  meta.registration_endpoint===eu+'/connect/register'&&meta.authorization_endpoint===eu+'/oauth2/authorize'&&
  meta.token_endpoint===eu+'/oauth2/token'&&meta.revocation_endpoint===eu+'/oauth2/revoke'&&
  has(meta.code_challenge_methods_supported,'S256')&&has(meta.token_endpoint_auth_methods_supported,'none')&&
  has(meta.response_types_supported,'code')&&has(meta.grant_types_supported,'authorization_code')&&
  has(rs.scopes_supported,'mcp.tools')&&has(meta.scopes_supported,'mcp.tools');
}
export function identify(data){
 if(!validId(data?.client_id)||data.client_secret||data.token_endpoint_auth_method!=='none'||
   !one(data.redirect_uris,callback)||data.scope!==undefined&&data.scope!==application.scope||
   data.grant_types!==undefined&&!one(data.grant_types,'authorization_code')||
   data.response_types!==undefined&&!one(data.response_types,'code'))return null;
 return data.client_id;
}
const common={credentials:'omit',cache:'no-store',mode:'cors',referrerPolicy:'no-referrer',redirect:'error'};
export async function boundedJson(r,max=65536){
 if(!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||''))throw Error('type');
 const reader=r.body.getReader(),decoder=new TextDecoder();let n=0,s='';
 while(true){
  const x=await reader.read();if(x.done)break;
  n+=x.value.length;if(n>max){await reader.cancel();throw Error('size')}
  s+=decoder.decode(x.value,{stream:true});
 }
 return JSON.parse(s+decoder.decode());
}
export async function metadata(request=fetch){
 const get=async path=>{
  const r=await request(eu+'/.well-known/'+path,{...common,signal:AbortSignal.timeout(12000)});
  if(r.status!==200)throw Error('metadata');
  return boundedJson(r);
 };
 const rs=await get('oauth-protected-resource/mcp'),meta=await get('oauth-authorization-server');
 return accepts(meta,rs)?meta:null;
}
export async function prepare(storage,request=fetch,now=Date.now()){
 let meta;
 try{meta=await metadata(request)}catch{return 'DOCUMENTS'}
 if(!meta)return 'PARAMETRES';
 try{
  const existing=storage.getItem(key);
  if(validId(existing))return 'DEJA-PRET';
  if(existing!==null)return 'STOCKAGE';
  if(storage.getItem(pending)!==null)return 'A-VERIFIER';
  storage.setItem(pending,String(now));
  if(storage.getItem(pending)!==String(now))return 'STOCKAGE';
 }catch{return 'STOCKAGE'}
 // No resubmission after an ambiguous response. Only persist the public ID.
 try{
  const r=await request(eu+'/connect/register',{...common,method:'POST',
   headers:{'Content-Type':'application/json','Accept':'application/json'},
   body:JSON.stringify(application),signal:AbortSignal.timeout(15000)});
  if(![200,201].includes(r.status)){
   if([400,401,403,404,405,415,422,429].includes(r.status)){
    storage.removeItem(pending);return 'REFUS-'+r.status;
   }
   return 'A-VERIFIER';
  }
  const id=identify(await boundedJson(r));
  if(!id)return 'REPONSE';
  storage.setItem(key,id);
  if(storage.getItem(key)!==id)return 'STOCKAGE';
  storage.removeItem(pending);return 'PRET';
 }catch{return 'A-VERIFIER'}
}
