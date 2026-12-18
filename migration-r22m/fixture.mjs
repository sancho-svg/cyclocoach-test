import {prepareBundle} from '../banc-r8f2-stockage/sources.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {makeBackup} from '../banc-r9n-backup/backup.mjs';
function stored(name,raw){
 const n=new TextEncoder().encode(name),b=new Uint8Array(raw),l=30+n.length+b.length,c=46+n.length,out=new Uint8Array(l+c+22),v=new DataView(out.buffer),u16=(p,x)=>v.setUint16(p,x,true),u32=(p,x)=>v.setUint32(p,x,true),crc=crc32(b);
 u32(0,0x04034b50);u16(4,20);u32(14,crc);u32(18,b.length);u32(22,b.length);u16(26,n.length);out.set(n,30);out.set(b,30+n.length);
 u32(l,0x02014b50);u16(l+4,20);u16(l+6,20);u32(l+16,crc);u32(l+20,b.length);u32(l+24,b.length);u16(l+28,n.length);out.set(n,l+46);u32(l+c,0x06054b50);u16(l+c+8,1);u16(l+c+10,1);u32(l+c+12,c);u32(l+c+16,l);return out.buffer;
}
const hex=x=>Array.from(new Uint8Array(x),n=>n.toString(16).padStart(2,'0')).join('');
export async function fixture(){
 const raw=qualifiedFixture({elapsed:100}),id=await hash(raw),doc={format:'CycloCoach',version:1,settings:[{id:'profile',value:{rest:50,threshold:150,max:180}}],rides:[{id,fit:hex(raw)}]};
 const seed=await prepareBundle(new Blob([JSON.stringify(doc)]),new Blob([stored('test.fit',raw)]));
 const files=[new Blob([qualifiedFixture({start:1165402800})])],catalog=await buildCatalog(seed,files),head={schema:'R9K-head-v1',base:[...sourceIdentity(seed)],catalog:[...catalog.source],count:1};
 return makeBackup(seed,{files,catalog,head});
}
