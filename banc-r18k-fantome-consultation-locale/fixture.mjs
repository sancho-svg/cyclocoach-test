import {prepareBundle} from '../banc-r8f2-stockage/sources.mjs';
import {seal,hash} from '../banc-r8f2-stockage/storage.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';

function stored(name,raw){
 const n=new TextEncoder().encode(name),b=new Uint8Array(raw),l=30+n.length+b.length,c=46+n.length,out=new Uint8Array(l+c+22),v=new DataView(out.buffer),u16=(p,x)=>v.setUint16(p,x,true),u32=(p,x)=>v.setUint32(p,x,true),crc=crc32(b);
 u32(0,0x04034b50);u16(4,20);u32(14,crc);u32(18,b.length);u32(22,b.length);u16(26,n.length);out.set(n,30);out.set(b,30+n.length);
 u32(l,0x02014b50);u16(l+4,20);u16(l+6,20);u32(l+16,crc);u32(l+20,b.length);u32(l+24,b.length);u16(l+28,n.length);out.set(n,l+46);u32(l+c,0x06054b50);u16(l+c+8,1);u16(l+c+10,1);u32(l+c+12,c);u32(l+c+16,l);return out.buffer;
}
const hex=x=>Array.from(new Uint8Array(x),n=>n.toString(16).padStart(2,'0')).join('');

import {roadFixture} from '../banc-r17m-fantome-gps-lacunes/fixture.mjs';

export async function seedBrowserFixture({eligible=true}={}){
 if(globalThis.location?.hostname!=='127.0.0.1')throw Error('loopback-fixture-only');
 const {openDB:openArchive,addCandidate}=await import('../banc-r8f2-stockage/storage.mjs');
 const {openDB:openCollection,append}=await import('../banc-r9k-storage/store.mjs');
 const raw=roadFixture({start:1165399200,elapsed:360,grade:5.2,events:eligible,edit:r=>({...r,cad:r.i<180?89:92})}),id=await hash(raw);
 const files=Array.from({length:3},(_,i)=>new Blob([roadFixture({start:1165399200+(i+1)*86400,elapsed:360,grade:5.2,events:eligible,edit:r=>({...r,cad:r.i<180?89:92})})]));
 const bundle=await prepareBundle(new Blob([JSON.stringify({format:'CycloCoach',version:1,settings:[{id:'profile',value:{rest:60,max:180,threshold:150}}],rides:[{id,fit:hex(raw)}]})]),new Blob([stored('test.fit',raw)]));
 const a=await openArchive();try{await addCandidate(a,bundle)}finally{a.close()}
 const b=await openCollection(undefined,{create:true});try{await append(b,bundle,files)}finally{b.close()}
}
