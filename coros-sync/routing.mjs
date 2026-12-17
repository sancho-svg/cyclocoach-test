// Display public COROS OAuth origins and static paths only, never queries or fragments.
export function corosRoute(value){
 try{
  const u=new URL(value);
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.search||u.hash||
     !/^([a-z0-9-]+\.)*coros\.com$/.test(u.hostname)||!/^[a-zA-Z/_.-]{1,90}$/.test(u.pathname))return null;
  return u.origin+u.pathname;
 }catch{return null}
}
export function declared(j){
 const fields=['resource','issuer','authorization_endpoint','token_endpoint','registration_endpoint','revocation_endpoint'];
 const out=Object.fromEntries(fields.filter(k=>j?.[k]).map(k=>[k,corosRoute(j[k])??'unverified']));
 if(Array.isArray(j?.authorization_servers))out.servers=j.authorization_servers.slice(0,4).map(s=>corosRoute(s)??'unverified');
 return out;
}
