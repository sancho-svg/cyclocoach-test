import {snapshot,hash} from './backup.mjs';
import {encodeFullBackup,decodeFullBackup} from './full-backup.mjs';
import {restoreFullBackup,inspectFullBackup} from './full-restore.mjs';
import {overview} from './d57-session-bench.mjs';
import {classifiedReport} from './classification.mjs';
import {correctedReport} from './corrections.mjs';
const $=id=>document.getElementById(id), sourceName='CycloCoach-H4-TEST', scratchName='CycloCoach-H5-D86-SCRATCH';
function open(name,create){return new Promise((ok,fail)=>{const q=indexedDB.open(name,1);q.onupgradeneeded=()=>{if(!create){q.transaction.abort();return;}for(const n of ['rides','settings'])q.result.createObjectStore(n,{keyPath:'id'});};q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error);});}
async function read(name,create=false){const db=await open(name,create);try{return await snapshot(db)}finally{db.close()}}
const canon=x=>Array.isArray(x)?x.map(canon):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
const equal=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
const settings=s=>s.filter(x=>x.id!=='h5d2-demo-links').sort((a,b)=>a.id.localeCompare(b.id));
async function summary(d){const get=k=>d.settings.find(s=>s.id===k)?.value;const c=get('h5b-distance-corrections')??{},cl=get('h5c-classifications')??{};const rows=d.rides.map(r=>({...r,report:classifiedReport(correctedReport(r.report,c[r.id]),cl[r.id])}));return {ids:await Promise.all(d.rides.map(async r=>({id:r.id,hash:await hash(r.buffer)}))),settings:settings(d.settings),overview:overview(rows,get('h5d2-real-links')??[],'2026-11-30T16:00:00Z')};}
function show(x){$('result').textContent=JSON.stringify(x,null,2)}
function bind(id,fn){$(id).onclick=async()=>{const controls=[...document.querySelectorAll('button,input')];controls.forEach(x=>x.disabled=true);$('status').textContent='Traitement en cours…';try{await fn();$('status').textContent='Terminé';}catch(e){$('status').textContent='Refus / erreur : '+e.message;}finally{controls.forEach(x=>x.disabled=false);}};}
async function selected(){const f=$('file').files[0];if(!f)throw Error('Sélectionner un fichier JSON');return f.text()}
bind('export',async()=>{const d=await read(sourceName);if(!d.rides.length)throw Error('Source vide');const text=await encodeFullBackup(d.rides,d.settings);const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='cyclocoach-h5d86-complet.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);show({fichiers:d.rides.length,octets:new Blob([text]).size,version:2});});
bind('inspect',async()=>show(await inspectFullBackup(await selected())));
bind('restore',async()=>{const text=await selected();const info=await inspectFullBackup(text);if(!confirm(`Restaurer ${info.rides} FIT uniquement dans la base isolée ?`))return;const db=await open(scratchName,true);try{show(await restoreFullBackup(db,text,{confirmed:true}));}finally{db.close()}});
bind('verify',async()=>{const a=await summary(await read(sourceName)),b=await summary(await read(scratchName));show({source:a.ids.length,restaures:b.ids.length,empreintesIdentiques:equal(a.ids,b.ids),empreintesConformes:b.ids.every(r=>r.id===r.hash),parametresIdentiques:equal(a.settings,b.settings),statistiquesIdentiques:equal(a.overview,b.overview),sourceBilan:a.overview,restaurationBilan:b.overview});});
