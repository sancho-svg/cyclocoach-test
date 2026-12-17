import {docs,readPublic} from './discovery.mjs';
import {corosRoute} from './routing.mjs';

// An observed host name is descriptive, not an instruction to send credentials.
export function regional(docsRead){
 const find=p=>docsRead.find(d=>d.path===p&&d.status===200&&d.info?.valid);
 const rs=find(docs[0])??find(docs[1]),as=find(docs[2]);
 const issuer=corosRoute(as?.routing?.issuer);
 const host=issuer?new URL(issuer).hostname:null;
 const match=host?.match(/^mcp([a-z]{0,5})\.coros\.com$/);
 const gateway=match?(match[1].toUpperCase()||'GLOBAL'):'?';
 const expected=match?'https://'+host:null;
 const exactResource=!!expected&&rs?.routing?.resource===expected+'/mcp';
 const consistent=exactResource&&issuer===expected+'/'&&rs.routing.servers?.includes(issuer);
 const flags=[consistent,as?.info?.pkce===true,as?.info?.publicClient===true,as?.info?.code===true,
   ...['authorization_endpoint','token_endpoint','registration_endpoint'].map(k=>{
    const v=corosRoute(as?.routing?.[k]);return !!(v&&expected&&v.startsWith(expected+'/')&&v!==issuer);
   })];
 const suffix=flags.map(v=>v?'1':'0').join('');
 const http=docs.map(p=>docsRead.find(r=>r.path===p)?.status??'X').join('.');
 const code='R21C · '+gateway+' · '+http+' · '+suffix;
 return {code,gateway,available:!!(rs&&as),aligned:flags.every(Boolean),loginEnabled:false};
}
export async function inspectPublic(progress=()=>{},request=fetch){
 const entries=[];
 for(const p of docs){
  progress(entries.length+1,docs.length);
  const x=await readPublic(p,request);entries.push(x);
 }
 return regional(entries);
}
