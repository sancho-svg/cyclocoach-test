import {parseGPX,MAX_BYTES} from '../h5d810/h6g3g6c46-gpx.mjs';
import {TILES,tileQuery,mergeTiles,failureCode} from './tiles.mjs';
import {parsePackage,readPublicMap,savePublicMap,MAX_NETWORK} from '../banc-r12r-audit/map-cache.mjs';
const mapKey=new URL('../banc-r12t-audit/public-map-diagnostic-cache.json',location.href).href;
const tileKey=i=>new URL('./public-tile-'+i+'.json',location.href).href;
const $=id=>document.getElementById(id),VERSION='R12U-v1',N=20,EXPECTED=57;
let cache=null,tests=null,network=null,source=null,transfer=null,parsed=null,bytes=null,digest=null,result=null,status='not-run',busy=false,cancel=null,invalid=false,last=null;
const ready=()=>cache?.ok&&cache.version===VERSION&&cache.passed===N&&cache.total===N&&tests?.passed===EXPECTED&&tests?.total===EXPECTED;
const offline=()=>ready()&&!navigator.onLine&&!document.hidden&&!invalid;
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
function buttons(){
 const free=ready()&&!busy&&!document.hidden&&!invalid;
 $('consent').disabled=!free||!navigator.onLine;$('fetch').disabled=!free||!navigator.onLine||!$('consent').checked;
 $('reuse').disabled=!free;$('network').disabled=!free;$('gpx').disabled=!free||!offline()||!network;
 $('item').disabled=!free||!offline()||!parsed;$('audit').disabled=!free||!offline()||!parsed||!network;
 $('cancel').disabled=!cancel;$('export').disabled=busy||!last||document.hidden;
}
function clearAudit(){parsed=null;bytes=null;digest=null;result=null;status='not-run';last=null;$('item').replaceChildren();$('gpx').value='';$('result').textContent='En attente.'}
function snapshot(){last={version:VERSION,cache,tests,source,transfer,status,result,networkAtEnd:navigator.onLine,interrupted:invalid,originalFileModified:false,coordinatesExported:false,routeGuidanceActive:false,gpsAccuracyValidated:false}}
function parseNetwork(text){return parsePackage(text).elements}
async function readResponse(r){
 if(!r.ok)throw Error('http-'+r.status);if(!r.body)throw Error('network-error');
 const reader=r.body.getReader(),chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>MAX_NETWORK)throw Error('response-too-large');chunks.push(value)}}
 catch(e){await reader.cancel().catch(()=>{});throw e}
 const b=new Uint8Array(total);let at=0;for(const x of chunks){b.set(x,at);at+=x.length}return new TextDecoder('utf-8',{fatal:true}).decode(b);
}
$('reload').onclick=()=>location.reload();
$('consent').onchange=buttons;
$('fetch').onclick=async()=>{
 if(!ready()||busy||!navigator.onLine||!$('consent').checked||document.hidden||invalid)return;
 busy=true;network=null;source=null;transfer=null;clearAudit();buttons();
 const started=performance.now(),parts=[],failures=[];let attempts=0,reused=0,downloaded=0,bytesReceived=0,reason='network-error',cacheSaved=false;
 const active=()=>navigator.onLine&&!document.hidden&&!invalid;
 try{
  for(let i=0;i<TILES.length;i++){
   if(!active())throw Error('interrupted');
   $('networkStatus').textContent='Zone '+(i+1)+'/'+TILES.length+' : vérification locale…';
   let p=null;
   try{const old=await readPublicMap(caches,tileKey(i));if(old.status==='ready'){p=old;reused++}}catch{}
   if(!p){
    for(const url of ['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter']){
     if(!active())throw Error('interrupted');
     attempts++;$('networkStatus').textContent='Zone '+(i+1)+'/'+TILES.length+' : téléchargement ('+parts.length+' sauvegardée(s))…';
     try{
      const response=await fetch(url,{method:'POST',body:new URLSearchParams({data:tileQuery(i)}),signal:AbortSignal.timeout(35000),credentials:'omit',referrerPolicy:'no-referrer'});
      const raw=await readResponse(response),parsedTile=parsePackage(raw);
      if(!active())throw Error('interrupted');
      try{await savePublicMap(caches,tileKey(i),raw)}catch{throw Error('cache-write-failed')}
      p=parsedTile;downloaded++;bytesReceived+=new TextEncoder().encode(raw).length;break;
     }catch(e){reason=failureCode(e);failures.push({tile:i+1,code:reason});if(reason==='interrupted'||reason==='cache-write-failed')throw Error(reason)}
    }
    if(!p)throw Error(reason);
   }
   if(!active())throw Error('interrupted');
   parts.push(p.elements);
  }
  const combined=mergeTiles(parts),raw=JSON.stringify({elements:combined}),p=parsePackage(raw);
  if(!active())throw Error('interrupted');
  await savePublicMap(caches,mapKey,raw);cacheSaved=true;
  if(!active())throw Error('interrupted');
  network=p.elements;source='public-tiles';transfer={attempts,reusedTiles:reused,downloadedTiles:downloaded,completedTiles:parts.length,totalTiles:TILES.length,elapsedMs:Math.round(performance.now()-started),bytes:bytesReceived,cacheSaved,failures,packageStats:p.stats};
  $('networkStatus').textContent='Réseau prêt — 4/4 zones. Copie locale enregistrée. Coupe Internet.';
 }catch(e){
  reason=failureCode(e);status='network-download-failed';transfer={attempts,reusedTiles:reused,downloadedTiles:downloaded,completedTiles:parts.length,totalTiles:TILES.length,elapsedMs:Math.round(performance.now()-started),reason,failures,cacheSaved};
  $('networkStatus').textContent=parts.length+'/4 zones prêtes. Arrêt : '+reason+'. Les zones sauvegardées sont conservées. Reprendre le téléchargement pour poursuivre.';
  snapshot();
 }finally{busy=false;buttons()}
};
$('reuse').onclick=async()=>{
 if(!ready()||busy||document.hidden||invalid)return;busy=true;network=null;source=null;transfer=null;clearAudit();buttons();const started=performance.now();
 try{const p=await readPublicMap(caches,mapKey);if(p.status!=='ready'){status='cache-'+p.status;throw Error(p.status)}if(invalid||document.hidden)throw Error('interrupted');network=p.elements;source='public-cache';transfer={attempts:0,elapsedMs:Math.round(performance.now()-started),cacheAgeMs:Date.now()-p.saved,packageStats:p.stats};$('networkStatus').textContent='Réseau prêt — copie locale, aucun téléchargement. Coupe Internet si nécessaire.'}
 catch(e){status='cache-unavailable';$('networkStatus').textContent='Copie locale indisponible ou périmée. Préparer le réseau public.';snapshot()}finally{busy=false;buttons()}
};
$('network').onchange=async()=>{
 if(!ready()||busy||document.hidden||invalid)return;const f=$('network').files[0];if(!f)return;
 busy=true;network=null;source=null;transfer=null;clearAudit();buttons();
 try{if(f.size<=0||f.size>MAX_NETWORK)throw Error();const p=parsePackage(await f.text());if(invalid||document.hidden)throw Error();network=p.elements;source='local-json';transfer={attempts:0,bytes:f.size,packageStats:p.stats};$('networkStatus').textContent='Réseau prêt en mémoire. Coupe Internet sans recharger.'}
 catch{$('networkStatus').textContent='Paquet non admissible ou incomplet.'}finally{busy=false;buttons()}
};
$('gpx').onchange=async()=>{
 if(!offline()||busy||!network)return;const f=$('gpx').files[0];parsed=null;bytes=null;digest=null;result=null;last=null;status='not-run';$('item').replaceChildren();if(!f)return;
 busy=true;buttons();try{if(f.size<=0||f.size>MAX_BYTES)throw Error();const b=new Uint8Array(await f.arrayBuffer()),h=await hash(b),p=parseGPX(b);if(!offline()||await hash(b)!==h)throw Error();bytes=b;digest=h;parsed=p;for(let i=0;i<p.items.length;i++){const o=document.createElement('option');o.value=i;o.textContent='Trace ou itinéraire '+(i+1);$('item').append(o)}$('result').textContent='GPX lu sans écriture. Lancer l’audit.'}catch{status='parse-refused';$('result').textContent='GPX non admissible.';snapshot()}finally{busy=false;buttons()}
};
$('item').onchange=()=>{last=null;result=null;status='not-run';$('result').textContent='Trace sélectionnée.';buttons()};
function runWorker(item,elements){return new Promise((ok,no)=>{
 let w,timer,settled=false;const finish=(r,e)=>{if(settled)return;settled=true;clearTimeout(timer);w?.terminate();cancel=null;e?no(Error(e)):ok(r)};
 try{w=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});cancel=()=>finish(null,'cancelled');buttons();w.onmessage=e=>{const r=e.data?.result;if(e.data?.ok===true&&r?.schema==='R12U-gap-audit-v1'&&r.coordinatesExported===false&&r.originalModified===false&&r.routeGuidanceActive===false&&r.continuityProven===false)finish(r,null);else finish(null,'audit-error')};w.onerror=e=>{e.preventDefault();finish(null,'worker-error')};w.onmessageerror=()=>finish(null,'worker-error');timer=setTimeout(()=>finish(null,'timeout'),30000);w.postMessage({item,elements})}catch{finish(null,'worker-error')}
})}
$('cancel').onclick=()=>cancel?.();
$('audit').onclick=async()=>{
 if(!offline()||busy||!parsed||!network)return;busy=true;result=null;last=null;status='running';buttons();$('result').textContent='Audit local en cours…';
 try{const r=await runWorker(parsed.items[Number($('item').value)],network);if(!offline()||await hash(bytes)!==digest||!offline())throw Error('interrupted');result=r;status=r.status;const lines=r.modes?Object.entries(r.modes).map(([k,x])=>(k==='forward'?'Sens normal':'Sens inverse')+' : '+Object.entries(x).map(([a,b])=>a+' = '+b).join(' ; ')):[];$('result').textContent='Audit : '+status+(r.limitReason?' ('+r.limitReason+')':'')+' — '+r.checkedGaps+'/'+r.gaps+' lacunes.\n'+lines.join('\n')+'\nAucun raccord ni guidage validé.'}
 catch(e){status=invalid?'interrupted':['cancelled','timeout','audit-error','worker-error','interrupted'].includes(e.message)?e.message:'audit-error';$('result').textContent='Audit non terminé : '+status}
 finally{snapshot();busy=false;buttons()}
};
$('export').onclick=()=>{if(!last||busy||document.hidden)return;const d={...last,exportedOnline:navigator.onLine},u=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-R12U.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)};
function invalidate(){if(busy){invalid=true;cancel?.()}buttons()}
window.addEventListener('online',invalidate);window.addEventListener('offline',()=>{if(busy)invalidate();else buttons()});window.addEventListener('pagehide',invalidate);document.addEventListener('visibilitychange',()=>{if(document.hidden&&busy)invalidate();else buttons()});
navigator.serviceWorker?.addEventListener('controllerchange',()=>{invalid=true;invalidate()});
function testWorker(){return new Promise((ok,no)=>{const w=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});let timer;const end=(value,error)=>{clearTimeout(timer);w.terminate();error?no(Error(error)):ok(value)};timer=setTimeout(()=>end(null,'test-timeout'),30000);w.onmessage=e=>e.data?.ok===true&&e.data.tests?.total===EXPECTED?end(e.data.tests):end(null,'test-error');w.onerror=()=>end(null,'test-error');w.postMessage({tests:true})})}
async function setup(){try{const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}),c=navigator.serviceWorker.controller;if(!c||c.scriptURL!==new URL('./sw.js',location.href).href){$('status').textContent='Recharger en ligne après installation.';return}cache=await new Promise((ok,no)=>{const ch=new MessageChannel(),timer=setTimeout(()=>{ch.port1.close();no(Error())},30000);ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();ok(e.data)};c.postMessage('audit-r12u',[ch.port2])});$('cache').textContent=cache.passed+'/'+N+' ressources vérifiées.';if(reg.waiting){invalid=true;$('status').textContent='Mise à jour : fermer et rouvrir en ligne.';return}$('status').textContent='Contrôles en cours…';tests=await testWorker();$('status').textContent=tests.passed+'/'+tests.total+' contrôles réussis. '+(ready()?'Banc prêt.':'Banc non admissible.');buttons()}catch{$('status').textContent='Cache non confirmé. Recharger en ligne.'}}
buttons();setup();
