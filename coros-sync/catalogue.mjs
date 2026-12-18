// R21F lists descriptions only. R21G separately allows a single selected FIT read. No
// credentials on disk, refresh, automatic reauthorization or change to a workout.
import {eu,resource,boundedJson} from './prepare.mjs';
const methods=['querySportRecords','queryActivitySummary','downloadActivityFitFiles','queryEvoLab'];
const versions=new Set(['2025-06-18','2025-11-25','2025-03-26']);
const fixed={method:'POST',credentials:'omit',cache:'no-store',mode:'cors',referrerPolicy:'no-referrer',redirect:'error'};
const safeToken=v=>typeof v==='string'&&v.length>0&&v.length<=16384&&/^[\x21-\x7e]+$/.test(v);
function form(fetcher,url,data,timeout){
 return fetcher(eu+url,{...fixed,signal:AbortSignal.timeout(timeout),headers:{
  'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:new URLSearchParams(data)});
}
function isMessage(j,id){return j?.jsonrpc==='2.0'&&j.id===id&&!j.error&&j.result&&typeof j.result==='object'}
async function message(r,id,max=1024*1024){
 const type=(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();

 if(type==='application/json'){
  const j=await boundedJson(r,max);
  if(isMessage(j,id))return j.result;
 }else if(type==='text/event-stream'){
  const reader=r.body.getReader(),dec=new TextDecoder();
  let total=0,s='';
  try{
   for(;;){
    const {value,done}=await reader.read();
    if(value){total+=value.byteLength;if(total>max)throw Error('limit');s+=dec.decode(value,{stream:true})}
    if(done)s+=dec.decode()+'\n\n';
    for(;;){
     const boundary=/\r?\n\r?\n/.exec(s);if(!boundary)break;
     const event=s.slice(0,boundary.index);s=s.slice(boundary.index+boundary[0].length);
     const data=event.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trimStart()).join('\n');
     if(!data)continue;
     const j=JSON.parse(data);
     if(isMessage(j,id))return j.result;
     if(j?.id===id)throw Error('protocol');
    }
    if(done)break;
   }
  }finally{reader.cancel().catch(()=>{})}
 }
 throw Error('format');
}
async function catalogue(bearer,request,rideDay,indoor,range,missing){
 let version=null,session=null;
 const timeout=AbortSignal.timeout(rideDay||range?55000:25000);
 async function send(entry){
  const headers={'Content-Type':'application/json',Accept:'application/json, text/event-stream',Authorization:'Bearer '+bearer};
  if(version)headers['MCP-Protocol-Version']=version;
  if(session)headers['Mcp-Session-Id']=session;
  const r=await request(resource,{...fixed,headers,signal:timeout,body:JSON.stringify({jsonrpc:'2.0',...entry})});
  if(!r.ok||r.status===204&&entry.id)return null;
  if(!entry.id){r.body?.cancel().catch(()=>{});return true}
  if(entry.id===1){
   session=r.headers.get('Mcp-Session-Id');
   if(session&&!safeToken(session))return null;
  }
  return message(r,entry.id,entry.params?.name==='downloadActivityFitFiles'?12*1024*1024:1024*1024);
 }
 const init=await send({method:'initialize',id:1,params:{protocolVersion:'2025-06-18',capabilities:{},
   clientInfo:{name:'CycloCoach AI',version:'R21F'}}});
 if(!init||!versions.has(init.protocolVersion))return 'INIT';
 version=init.protocolVersion;
 const notified=await send({method:'notifications/initialized'});
 if(!notified)return 'PROTOCOLE';
 const found=new Set(),cursors=new Set();let cursor;
 for(let page=0;page<5;page++){
  const result=await send({method:'tools/list',id:2+page,params:cursor?{cursor}:{}});
  if(!Array.isArray(result?.tools)||result.tools.length>500)return 'LISTE';
  for(const tool of result.tools)if(methods.includes(tool?.name))found.add(tool.name);
  cursor=result.nextCursor;
  if(cursor==null||cursor===''){
   if(range){
    if(rideDay||indoor||!found.has(methods[0]))return 'FONCTIONS-ABSENTES';
    const {scan}=await import('./semaine.mjs');
    let count=0;
    if(missing&&!methods.slice(0,3).every(m=>found.has(m)))return 'FONCTIONS-ABSENTES';
    const result=await scan(range,args=>{
     if(++count>13)throw Error('limit');
     return send({method:'tools/call',id:10+count,params:{name:'querySportRecords',arguments:args}});
    });
    if(!missing||!result.batch)return result;
    const {downloadMissing}=await import('./manquante.mjs');
    return downloadMissing(result.batch,(name,args)=>send({method:'tools/call',id:10+(++count),params:{name,arguments:args}}));
   }
   if(!rideDay)return 'CATALOGUE-'+methods.map(m=>found.has(m)?'1':'0').join('');
   if(!methods.slice(0,3).every(m=>found.has(m)))return 'FONCTIONS-ABSENTES';
   const {oneRide}=await import('./sortie.mjs?v=21h');
   let count=0;
   return oneRide(rideDay,(name,args)=>{
    if(count>=3||name!==methods[count])throw Error('method');
    return send({method:'tools/call',id:10+count++,params:{name,arguments:args}});
   },Date.now(),indoor);
  }
  if(!safeToken(cursor)||cursors.has(cursor))return 'PAGES';
  cursors.add(cursor);
 }
 return 'PAGES';
}
async function retire(request,client,token,hint){
 try{
  const response=await form(request,'/oauth2/revoke',{client_id:client,token,token_type_hint:hint},7500);
  response.body?.cancel().catch(()=>{});
  return response.status===200;
 }catch{return false}
}
export async function inspectOnce(authorization,request=fetch,rideDay=null,indoor=false,range=null,missing=false){
 const {id,redirect,verifier,code}=authorization;
 let t,access,refresh;
 try{
  const response=await form(request,'/oauth2/token',{grant_type:'authorization_code',code,
   redirect_uri:redirect,client_id:id,code_verifier:verifier,resource},15000);
  if(!response.ok){
   response.body?.cancel().catch(()=>{});
   return {status:'ECHANGE-'+response.status,cleanup:'SANS-JETON'};
  }
  t=await boundedJson(response);
  access=t?.access_token;refresh=t?.refresh_token;
 }catch{return {status:'ECHANGE-INCERTAIN',cleanup:'NON-CONFIRME'}}
 let batch=null,candidate=null,display=null,status='PORTEE',cleanup='NON-CONFIRME';
 try{
  // OAuth permits omission of scope for an unchanged grant. Stop on any
  // explicit addition and on issuance of an unexpected refresh or ID token.
  if(!safeToken(access)||typeof t.token_type!=='string'||t.token_type.toLowerCase()!=='bearer')status='FORMAT-JETON';
  else if((t.scope===undefined||t.scope==='mcp.tools')&&!refresh&&!t.id_token){
   const answer=await catalogue(access,request,rideDay,indoor,range,missing);
   if(typeof answer==='string')status=answer;
   else{status=answer.status;display=answer.display??null;candidate=answer.candidate;batch=answer.batch}
  }
 }catch{status='LECTURE-ECHEC'}
 finally{
  const a=safeToken(access)&&await retire(request,id,access,'access_token');
  const b=!refresh||safeToken(refresh)&&await retire(request,id,refresh,'refresh_token');
  if(a&&b)cleanup='REVOCATION-200';
  access=refresh=t=null;
 }
 if(missing)return candidate&&cleanup==='REVOCATION-200'?{status,cleanup,candidate,display}:{status,cleanup};
 if(range&&batch&&cleanup==='REVOCATION-200')return {status,cleanup,batch};
 if(indoor&&candidate&&cleanup==='REVOCATION-200')return {status,cleanup,display,candidate};
 return display?{status,cleanup,display}:{status,cleanup};
}
