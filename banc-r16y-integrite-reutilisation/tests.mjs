import {verifiedStamp} from './session.mjs';
import {roadFixture} from '../banc-r14j-preuves-environnements/road-fixture.mjs';
import {prepareBundle} from '../banc-r8f2-stockage/sources.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';
function storedZip(files){
 const rows=files.map((f,i)=>({name:new TextEncoder().encode('ride-'+i+'.fit'),b:new Uint8Array(f)}));
 const local=rows.reduce((s,x)=>s+30+x.name.length+x.b.length,0),central=rows.reduce((s,x)=>s+46+x.name.length,0);
 const out=new Uint8Array(local+central+22),v=new DataView(out.buffer),u16=(p,x)=>v.setUint16(p,x,true),u32=(p,x)=>v.setUint32(p,x,true);
 let p=0,q=local;
 for(const {name:n,b} of rows){
  const c=crc32(b);u32(p,0x04034b50);u16(p+4,20);u32(p+14,c);u32(p+18,b.length);u32(p+22,b.length);u16(p+26,n.length);out.set(n,p+30);out.set(b,p+30+n.length);
  u32(q,0x02014b50);u16(q+4,20);u16(q+6,20);u32(q+16,c);u32(q+20,b.length);u32(q+24,b.length);u16(q+28,n.length);u32(q+42,p);out.set(n,q+46);
  p+=30+n.length+b.length;q+=46+n.length;
 }
 u32(q,0x06054b50);u16(q+8,rows.length);u16(q+10,rows.length);u32(q+12,central);u32(q+16,local);return out.buffer;
}
const hex=x=>Array.from(new Uint8Array(x),n=>n.toString(16).padStart(2,'0')).join('');



export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const a=roadFixture({elapsed:300,grade:0}),b=roadFixture({start:1165399200+86400,elapsed:300,grade:0}),id=await hash(a);
 const seed=await prepareBundle(new Blob([JSON.stringify({format:'CycloCoach',version:1,settings:[],rides:[{id,fit:hex(a)}]})]),new Blob([storedZip([a])]));
 const file=new Blob([b]),base=sourceIdentity(seed),s={head:{schema:'R9K-head-v1',base:[...base],catalog:[...base],count:1},files:[file]};
 const run=(x=seed,y=s,o={})=>verifiedStamp(x,y,o);
 const changed=async blob=>{const bytes=new Uint8Array(await blob.arrayBuffer());bytes[0]^=1;return new Blob([bytes])};
 await test('empreinte originale indépendante calculée',async()=>{const r=await run();return r.fingerprints.length===1&&r.fingerprints[0]===await hash(b)});
 await test('réutilisation identique déterministe',async()=>JSON.stringify(await run())===JSON.stringify(await run()));
 await test('mutation FIT à taille et pointeur identiques détectable',async()=>{const x=await changed(file),r=await run(),q=await run(seed,{...s,files:[x]});return x.size===file.size&&r.fingerprints[0]!==q.fingerprints[0]&&JSON.stringify(r.head)===JSON.stringify(q.head)});
 await test('mutation archive JSON de même taille refusée',async()=>reject(async()=>run({...seed,json:await changed(seed.json)})));
 await test('mutation archive ZIP de même taille refusée',async()=>reject(async()=>run({...seed,zip:await changed(seed.zip)})));
 await test('mutation texte index de même longueur refusée',()=>reject(()=>run({...seed,index:' '+seed.index.slice(1)})));
 await test('pointeur divergent refusé',()=>reject(()=>run(seed,{...s,head:{...s.head,count:2}})));
 await test('interruption refuse un résultat partiel',()=>reject(()=>run(seed,s,{active:()=>false})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
