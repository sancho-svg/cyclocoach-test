// R9N: portable private backup, exact originals; no modification of live stores.
import {verify,hash} from '../banc-r8f2-stockage/storage.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {inspectCollection} from '../banc-r9j-collection/reader.mjs';
import {requireCollection,checkedContext} from '../banc-r9l-direct/reader.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB,inspect} from '../banc-r9k-storage/store.mjs';
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true}),MAGIC='CCAI9N1\n',MAX=1024**3,MAX_HEADER=4*1024**2,MAX_INDEX=64*1024**2;
const check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),size=(n,lo,hi)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
export async function makeBackup(seed,s,{active=()=>true}={}){
 check(active(),'Interruption');requireCollection(seed,s);
 const c=await buildCatalog(seed,s.files,{active});
 check(same(c.source,s.head.catalog)&&same(c.rows,s.catalog.rows),'Collection divergente');
 const index=enc.encode(seed.index),h={schema:'R9N-private-backup-v1',base:[...sourceIdentity(seed)],catalog:[...c.source],json:seed.json.size,zip:seed.zip.size,index:index.length,fits:c.rows.map((r,i)=>({id:r.id,size:s.files[i].size}))};
 const header=enc.encode(JSON.stringify(h));check(header.length<=MAX_HEADER&&index.length<=MAX_INDEX,'En-tête hors limites');
 const prefix=new Uint8Array(12);prefix.set(enc.encode(MAGIC));new DataView(prefix.buffer).setUint32(8,header.length,true);
 const result=new Blob([prefix,header,seed.json,seed.zip,index,...s.files],{type:'application/octet-stream'});
 check(result.size<=MAX&&active(),'Sauvegarde hors limites ou interruption');return result;
}
export async function readBackup(blob,{active=()=>true}={}){
 const guard=()=>check(active(),'Interruption');guard();
 check(blob instanceof Blob&&size(blob.size,13,MAX),'Sauvegarde hors limites');
 const p=await blob.slice(0,12).arrayBuffer();guard();check(dec.decode(new Uint8Array(p,0,8))===MAGIC,'Format inconnu');
 const n=new DataView(p).getUint32(8,true);check(size(n,1,MAX_HEADER)&&12+n<=blob.size,'En-tête tronqué');
 const h=JSON.parse(dec.decode(await blob.slice(12,12+n).arrayBuffer()));guard();
 check(h?.schema==='R9N-private-backup-v1'&&Array.isArray(h.base)&&h.base.length===3&&h.base.every(hex)&&Array.isArray(h.catalog)&&h.catalog.length===3&&h.catalog.every(hex)&&size(h.json,1,128*1024**2)&&size(h.zip,1,128*1024**2)&&size(h.index,1,MAX_INDEX)&&Array.isArray(h.fits)&&size(h.fits.length,1,10000)&&h.fits.every(f=>hex(f?.id)&&size(f.size,14,16*1024**2)),'Inventaire invalide');
 check(12+n+h.json+h.zip+h.index+h.fits.reduce((a,f)=>a+f.size,0)===blob.size,'Longueur divergente');
 let off=12+n;const take=k=>{const b=blob.slice(off,off+k);off+=k;return b};
 const json=take(h.json),zip=take(h.zip),ib=take(h.index),index=dec.decode(await ib.arrayBuffer());guard();
 const seed={schema:'R8F-isolated-archive-v1',json,zip,index,jsonHash:h.base[0],zipHash:h.base[1],indexHash:h.base[2]};
 await verify(seed,{active});const files=h.fits.map(f=>take(f.size));const catalog=await buildCatalog(seed,files,{active});guard();
 check(same(catalog.source,h.catalog)&&catalog.rows.every((r,i)=>r.id===h.fits[i].id),'FIT ou catalogue divergent');
 const head={schema:'R9K-head-v1',base:[...h.base],catalog:[...h.catalog],count:files.length};
 return {seed,collection:requireCollection(seed,{head,files,catalog})};
}
export async function reviewBackup(blob,asOf,options={}){
 const {seed,collection:s}=await readBackup(blob,options);
 const raw=await inspectCollection(seed,s.files,options),c=checkedContext(raw,s,asOf);
 return {report:{schema:'R9N-backup-review-v1',activities:c.summary.context.activities,independentFITs:s.files.length,originalArchivesVerified:true,fullBackupRead:true,fullContextRecalculated:true,portable:true,bytes:blob.size,realStoresModified:false,restoreAuthorized:false,activationAuthorized:false,coach:c.summary},display:c.display};
}
export async function makeStoredBackup(asOf,options={}){
 const active=options.active??(()=>true),seed=await readSeed(),db=await openDB();let s;try{s=await inspect(db,seed,options)}finally{db.close()}
 const blob=await makeBackup(seed,s,options),r=await reviewBackup(blob,asOf,options);
 const after=await readSeed();await verify(after,{active});const db2=await openDB();let last;try{last=await inspect(db2,after,{active})}finally{db2.close()}
 check(active()&&same(sourceIdentity(seed),sourceIdentity(after))&&same(last.head,s.head),'Sources changées pendant la sauvegarde');
 return {blob,report:{...r.report,currentSourcesVerified:true,exactOriginalsPreserved:true},display:r.display};
}
