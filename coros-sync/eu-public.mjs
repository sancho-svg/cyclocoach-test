// Explicit EU region reported in the R21C phone test. Only GET of public
// metadata and OPTIONS, no client registration and no user credentials in CI.
import {docs,readPublic} from './discovery.mjs';
import {regional} from './regional.mjs';
const web='https://sancho-svg.github.io',eu='https://mcpeu.coros.com';
const rows=[];
for(const path of [docs[0],docs[2]]){
 const row=await readPublic(path,async (_,options)=>{
  const response=await fetch(eu+path,options);
  if(response.ok){
   const meta=await response.clone().json().catch(()=>null);
   const scopes=Array.isArray(meta?.scopes_supported)?meta.scopes_supported.filter(x=>typeof x==='string'&&/^[a-zA-Z0-9._:-]{1,60}$/.test(x)).slice(0,40):null;
   console.log('CHECK-EU scopes',JSON.stringify(scopes));
   if(path===docs[2])console.log('CHECK-EU modes',JSON.stringify({
    fragment:meta?.response_modes_supported?.includes('fragment')===true,
    query:meta?.response_modes_supported?.includes('query')===true,
    code:meta?.grant_types_supported?.includes('authorization_code')===true,
    revocationPublic:meta?.revocation_endpoint_auth_methods_supported?.includes('none')===true
   }));
  }
  return response;
 },{Origin:web});
 console.log('CHECK-EU',JSON.stringify(row));rows.push(row);
}
const result=regional(rows);
if(result.aligned&&result.gateway==='EU'){
 const routes=rows[1].routing;
 for(const [key,endpoint,headers] of [['registration',routes.registration_endpoint,'content-type'],['exchange',routes.token_endpoint,'content-type'],['transport',rows[0].routing.resource,'authorization,content-type,mcp-protocol-version']]){
  if(![eu+'/connect/register',eu+'/oauth2/token',eu+'/mcp'].includes(endpoint))continue;
  try{
   const r=await fetch(endpoint,{method:'OPTIONS',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000),headers:{Origin:web,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':headers}});
   const allowed=(name,value)=>{const a=(r.headers.get('access-control-allow-'+name)||'').toLowerCase().split(',').map(s=>s.trim());return a.includes(value)||(value!=='authorization'&&a.includes('*'))};
   console.log('CHECK-EU',key,JSON.stringify({status:r.status,origin:allowed('origin',web),post:allowed('methods','post'),headers:headers.split(',').every(h=>allowed('headers',h))}));
  }catch{console.log('CHECK-EU',key,'unavailable')}
 }
}
import {metadata} from './prepare.mjs';
try{const exact=await metadata();console.log('RESULT-EU metadata for preparation',!!exact)}catch{console.log('RESULT-EU metadata unavailable')}
