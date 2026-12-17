import {regional} from './regional.mjs';
import {origin,resource,docs,readPublic,decision} from './discovery.mjs';
const web='https://sancho-svg.github.io';
const results=[];
for(const path of docs){
 const r=await readPublic(path,fetch,{Origin:web});results.push(r);
 console.log('DOC',JSON.stringify(r));
}
console.log('DISCOVERY',JSON.stringify(decision(results)));
// Browser preflight policy only. No POST, credentials or body.
try{
 const res=await fetch(resource,{method:'OPTIONS',redirect:'error',credentials:'omit',
  signal:AbortSignal.timeout(10000),headers:{Origin:web,'Access-Control-Request-Method':'POST',
   'Access-Control-Request-Headers':'authorization,content-type,mcp-protocol-version'}});
 const has=(name,v)=>(res.headers.get('access-control-allow-'+name)||'').toLowerCase().split(',').map(s=>s.trim()).includes(v);
 console.log('MCP-PREFLIGHT',JSON.stringify({status:res.status,origin:has('origin',web)||has('origin','*'),
  post:has('methods','post')||has('methods','*'),authorization:has('headers','authorization'),
  type:has('headers','content-type')||has('headers','*'),version:has('headers','mcp-protocol-version')||has('headers','*')}));
}catch{console.log('MCP-PREFLIGHT unavailable')}
for(const item of results)if(item.routing)console.log('CHECK-ROUTING',JSON.stringify(item.routing));
console.log('RESULT-REGION',regional(results).code);
await import('./eu-public.mjs');
