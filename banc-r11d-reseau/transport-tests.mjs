import {discoverDetailed,failureInfo} from './transport.mjs';
const req={topic:'cadence',consent:true,online:true,year:2026};
const raw={hitCount:1,resultList:{result:[{source:'MED',id:'28095074',title:'Fixture only',pubYear:'2017'}]}};
const response=(body=JSON.stringify(raw),status=200,type='application/json',headers={})=>new Response(body,{status,headers:{'content-type':type,...headers}});
export async function runTransportTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const fail=async(fetcher,opts={},r=req)=>{try{await discoverDetailed(r,{fetcher,...opts});return null}catch(e){return failureInfo(e)}};
 await check('R11D : requête réussie, diagnostic sans contenu',async()=>{let x=await discoverDetailed(req,{fetcher:async()=>response()});return x.page.records.length===1&&x.transport.code==='success'&&x.transport.httpStatus===200&&!JSON.stringify(x.transport).includes('Fixture')});
 await check('R11D : refus sans consentement avant réseau',async()=>{let n=0,x=await fail(async()=>{n++;return response()},{},{...req,consent:false});return n===0&&x.code==='not-authorized'});
 await check('R11D : refus réseau ou CORS sans supposer la cause',async()=>{let x=await fail(async()=>{throw new TypeError('secret fixture')});return x.code==='network-or-cors'&&x.httpStatus===null&&!JSON.stringify(x).includes('secret')});
 await check('R11D : erreur HTTP 503 distinguée',async()=>{let x=await fail(async()=>response('{}',503));return x.code==='http'&&x.httpStatus===503});
 await check('R11D : format de contenu non JSON distingué',async()=>(await fail(async()=>response('<html>',200,'text/html'))).code==='mime');
 await check('R11D : JSON mal formé distingué',async()=>(await fail(async()=>response('broken'))).code==='json');
 await check('R11D : schéma bibliographique invalide distingué',async()=>(await fail(async()=>response('{}'))).code==='schema');
 await check('R11D : taille annoncée excessive',async()=>(await fail(async()=>response('{}',200,'application/json',{'content-length':'524289'}))).code==='size');
 await check('R11D : taille réelle excessive',async()=>(await fail(async()=>response(' '.repeat(524289)))).code==='size');
 await check('R11D : annulation par l’utilisateur',async()=>{const c=new AbortController();return (await fail(async()=>{c.abort();return response()},{signal:c.signal})).code==='cancelled'});
 await check('R11D : délai dépassé distingué',async()=>(await fail(async(_u,o)=>new Promise((_,no)=>o.signal.addEventListener('abort',()=>no(Error('abort')),{once:true})),{timeoutMs:5})).code==='timeout');
 await check('R11D : interruption de la lecture',async()=>{let a=true;return (await fail(async()=>{a=false;return response()},{active:()=>a})).code==='inactive'});
 await check('R11D : réseau sans cookie, référent ou redirection',async()=>{let o;await discoverDetailed(req,{fetcher:async(_u,x)=>{o=x;return response()}});return o.credentials==='omit'&&o.referrerPolicy==='no-referrer'&&o.redirect==='error'&&o.mode==='cors'});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
