import {createBlockStore,emptyHead,blockKey,encodeRows,sha256} from './blocks.mjs';
const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error('Différence')};
const ok=v=>{if(!v)throw Error('Assertion non satisfaite')};
const reject=async f=>{let failed=false;try{await f()}catch{failed=true}ok(failed)};
const bytes=(...v)=>Uint8Array.from(v);
const row=(seq,series='ride',t=seq)=>({seq,event:{schema:'CycloCoach/source-event/1',mode:'simulation',sessionId:series,source:'heart',generation:1,id:seq,receivedAt:t,utcMs:1700000000000+t,unit:'HRS-frame',quality:'sample',payload:[6,130]}});
export async function runTests({open,remove,unique,progress=()=>{},active=()=>true}){const checks=[],handles=[],names=[];let port,store,name;const bind=p=>createBlockStore({mode:'simulation',port:p});const test=async(n,f)=>{if(!active())throw Error('Conditions modifiées');progress(n);try{await f();if(!active())throw Error('Conditions modifiées');checks.push({name:n,ok:true});}catch(e){checks.push({name:n,ok:false,error:String(e)});}};const fresh=async()=>{const n=unique();names.push(n);const p=await open(n);handles.push(p);return p;};let before,first,orig;
 try{
 await test('Base historique interdite',()=>reject(()=>open('cyclocoach-real')));
 port=await fresh();name=port.name;store=bind(port);
 await test('Base isolée vide',async()=>eq(await store.head('ride','events'),emptyHead('ride','events')));
 await test('Bloc canonique : écriture atomique',async()=>{before=await store.head('ride','events');first=await store.append('ride','events',before,encodeRows([row(1),row(2)]));ok(first.status==='added'&&first.head.count===1&&first.head.rows===2)});
 await test('Rejeu identique sans double écriture',async()=>{const d=await store.append('ride','events',before,encodeRows([row(1),row(2)]));eq(d,{status:'duplicate',head:first.head})});
 await test('Rejeu divergent refusé',async()=>reject(()=>store.append('ride','events',before,encodeRows([row(1),row(2,'ride',3)]))));
 await test('Numéro de ligne discontinu refusé',async()=>reject(()=>store.append('ride','events',first.head,encodeRows([row(4)]))));
 await test('Horloge reculée refusée',async()=>reject(()=>store.append('ride','events',first.head,encodeRows([row(3,'ride',1)]))));
 await test('Événement réel refusé dans le banc',async()=>{const r=row(3);r.event.mode='real';await reject(()=>store.append('ride','events',first.head,encodeRows([r])))});
 await test('Annulation après écritures : état intact',async()=>{await reject(()=>store.append('ride','events',first.head,encodeRows([row(3)]),{abort:true}));eq(await store.head('ride','events'),first.head);eq(await port.block(blockKey('ride',1)),null)});
 await test('Deux connexions : un seul bloc divergent accepté',async()=>{const p=await open(name);handles.push(p);const other=bind(p);const r=await Promise.allSettled([store.append('ride','events',first.head,encodeRows([row(3)])),other.append('ride','events',first.head,encodeRows([row(3,'ride',4)]))]);eq(r.filter(x=>x.status==='fulfilled').length,1);eq((await store.verify('ride','events')).head.rows,3)});
 await test('Fermeture et réouverture : chaîne intacte',async()=>{const h=await store.head('ride','events');port.close();port=await open(name);handles.push(port);store=bind(port);eq((await store.verify('ride','events')).head,h)});
 await test('Historique long : 100 blocs et 25 600 lignes',async()=>{let h=await store.head('long','events');for(let i=0;i<100;i++){if(!active())throw Error('Interruption');h=(await store.append('long','events',h,encodeRows(Array.from({length:256},(_,j)=>row(i*256+j+1,'long'))))).head;}const v=await store.verify('long','events');ok(v.head.count===100&&v.head.rows===25600);eq(v.head,h)});
 await test('Original FIT fictif : copie indépendante du tampon',async()=>{orig=bytes(1,2,3,4,5,6);const h=await store.head('fit-fixture','fit');const part=orig.slice(0,3);const pending=store.append('fit-fixture','fit',h,part);part.fill(9);const a=await pending;await store.append('fit-fixture','fit',a.head,orig.slice(3));});
 await test('Original incomplet non disponible',()=>reject(()=>store.original('fit-fixture','fit')));
 await test('Sceau divergent refusé',()=>reject(()=>store.sealOriginal('fit-fixture','fit','0'.repeat(64))));
 await test('Annulation de sceau : original toujours indisponible',async()=>{await reject(async()=>store.sealOriginal('fit-fixture','fit',await sha256(orig),{abort:true}));await reject(()=>store.original('fit-fixture','fit'))});
 await test('Sceau exact et original octet pour octet',async()=>{const h=await store.sealOriginal('fit-fixture','fit',await sha256(orig));eq(h.seal.digest,await sha256(orig));eq([...new Uint8Array(await (await store.original('fit-fixture','fit')).arrayBuffer())],[...orig])});
 await test('Original scellé non modifiable',async()=>{const h=await store.head('fit-fixture','fit');await reject(()=>store.append('fit-fixture','fit',h,bytes(7)));await reject(()=>store.head('fit-fixture','gpx'))});
 await test('GPX fictif : octets UTF-8 préservés',async()=>{const raw=new TextEncoder().encode('<gpx>Épreuve fictive</gpx>');await store.append('gpx-fixture','gpx',await store.head('gpx-fixture','gpx'),raw);await store.sealOriginal('gpx-fixture','gpx',await sha256(raw));eq([...new Uint8Array(await (await store.original('gpx-fixture','gpx')).arrayBuffer())],[...raw])});
 await test('Bloc altéré détecté en relecture',async()=>{const tampered=bind({...port,block:async k=>{const b=await port.block(k);if(b)b.payload[0]^=255;return b;}});await reject(()=>tampered.verify('ride','events'));eq((await store.verify('ride','events')).head.rows,3)});
 }catch(e){checks.push({name:'Exécution globale',ok:false,error:String(e)})}finally{let clean=true;for(const p of handles)try{p.close()}catch{clean=false}for(const n of names)try{await remove(n)}catch{clean=false}checks.push({name:'Nettoyage des seules bases créées par le test',ok:clean});}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length,expected:21};}
