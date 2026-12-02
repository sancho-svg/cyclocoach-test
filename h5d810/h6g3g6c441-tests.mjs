import {createDownloader,BACKUP,MODES} from './h6g3g6c441-network.mjs';
import {ENDPOINT,prepareMap} from './h6g3g6c44-map.mjs';
export async function runNetworkTests(){const results=[],z={id:'a',bbox:[47.31,5.03,47.33,5.05]},raw={elements:[{type:'node',id:1,lat:47.32,lon:5.04},{type:'node',id:2,lat:47.321,lon:5.04},{type:'way',id:3,nodes:[1,2],tags:{highway:'residential'}}]},ok=()=>new Response(JSON.stringify(raw)),http=n=>new Response('',{status:n}),eq=(a,b)=>{if(a!==b)throw Error(`${a} != ${b}`);},reject=async(p)=>{try{await p;}catch{return;}throw Error('Rejet attendu');};async function t(n,f){try{await f();results.push([n,true]);}catch(e){results.push([n,false,String(e)]);}}
 const setup=(answers,extra={})=>{const calls=[],waits=[];const d=createDownloader({mode:'auto',consent:true,wait:async ms=>waits.push(ms),fetcher:async(u,o)=>{calls.push(u);eq(o.credentials,'omit');eq(o.redirect,'error');eq(o.referrerPolicy,'no-referrer');if(!o.body.get('data').includes(z.bbox.join(',')))throw Error('Rectangle absent');const a=answers.shift();if(!a)throw Error('Appel inattendu');return a();},...extra});return {d,calls,waits};};
 await t('Principal disponible : un seul appel',async()=>{const {d,calls}=setup([ok]);eq((await d(z)).sourceEndpoint,ENDPOINT);eq(calls.length,1);});
 await t('502 : basculement après 5 secondes',async()=>{const {d,calls,waits}=setup([()=>http(502),ok]);eq((await d(z)).sourceEndpoint,BACKUP);eq(calls.join('|'),[ENDPOINT,BACKUP].join('|'));eq(waits[0],5000);});
 await t('Erreur réseau : secours autorisé',async()=>{const {d}=setup([()=>{throw new TypeError('Failed to fetch');},ok]);eq((await d(z)).sourceEndpoint,BACKUP);});
 await t('Principal seul : aucun secours',async()=>{const {d,calls}=setup([()=>http(502)],{mode:'primary'});await reject(d(z));eq(calls.length,1);});
 await t('Secours seul : aucun principal',async()=>{const {d,calls}=setup([ok],{mode:'backup'});await d(z);eq(calls[0],BACKUP);eq(calls.length,1);});
 await t('Consentement absent : aucun envoi',async()=>{const {d,calls}=setup([],{consent:false});await reject(d(z));eq(calls.length,0);});
 for(const code of [400,403,429])await t(`HTTP ${code} : aucun basculement`,async()=>{const {d,calls}=setup([()=>http(code)]);await reject(d(z));eq(calls.length,1);});
 await t('JSON invalide : pas de secours',async()=>{const {d,calls}=setup([()=>new Response('invalide')]);await reject(d(z));eq(calls.length,1);});
 await t('Deux serveurs indisponibles : arrêt',async()=>{const {d,calls}=setup([()=>http(502),()=>http(503)]);await reject(d(z));eq(calls.length,2);});
 await t('Secours conservé pour la zone suivante',async()=>{const {d,calls}=setup([()=>http(502),ok,ok]);await d(z);await d(z);eq(calls.join('|'),[ENDPOINT,BACKUP,BACKUP].join('|'));});
 await t('Annulation avant requête',async()=>{const c=new AbortController();c.abort();const {d,calls}=setup([]);await reject(d(z,{signal:c.signal}));eq(calls.length,0);});
 await t('Annulation pendant temporisation : aucun secours',async()=>{const c=new AbortController();const {d,calls}=setup([()=>http(502)],{wait:async()=>c.abort()});await reject(d(z,{signal:c.signal}));eq(calls.length,1);});
 await t('Annulation pendant requête : aucun secours',async()=>{const c=new AbortController();const {d,calls}=setup([()=>{c.abort();throw new TypeError('abort');}]);await reject(d(z,{signal:c.signal}));eq(calls.length,1);});
 await t('Délai dépassé : secours autorisé',async()=>{let calls=0;const d=createDownloader({mode:'auto',consent:true,timeoutMs:10,wait:async()=>{},fetcher:async(u,o)=>{calls++;if(u===BACKUP)return ok();return new Promise((_,no)=>o.signal.addEventListener('abort',()=>no(Error('abort')),{once:true}));}});eq((await d(z)).sourceEndpoint,BACKUP);eq(calls,2);});
 await t('Zone enregistrée : aucune requête supplémentaire',async()=>{const {d,calls}=setup([]);const c=await prepareMap({zones:[z],gaps:[],segmentBreaks:0},{consent:true,load:async()=>[{zoneId:z.id,raw,bytes:100}],download:d,pause:async()=>{}});eq(c.complete,1);eq(calls.length,0);});
 await t('Mode inconnu refusé',()=>{let refused=false;try{createDownloader({mode:'x'});}catch{refused=true;}eq(refused,true);});
 return results;}
