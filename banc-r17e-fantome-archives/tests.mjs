import {inspectGhostCollection,publicSummary} from './collection.mjs';
import {roadFixture} from '../banc-r14j-preuves-environnements/road-fixture.mjs';
import {prepareBundle} from '../banc-r8f2-stockage/sources.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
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
 const start=1165399200,now=Date.parse('2027-01-01T12:00:00Z'),limits={durationMinutes:[4,8],distanceKm:[1,3],ascentM:[0,100],ageDays:[1,100]};
 const a=roadFixture({start,elapsed:300,grade:0}),b=roadFixture({start:start+86400,elapsed:360,grade:0}),c=roadFixture({start:start+172800,elapsed:360,grade:10});
 const idA=await hash(a),idB=await hash(b),idC=await hash(c);
 const seed=await prepareBundle(new Blob([JSON.stringify({format:'CycloCoach',version:1,settings:[],rides:[{id:idA,fit:hex(a)}]})]),new Blob([storedZip([a])]));
 const files=[new Blob([b]),new Blob([c])],args={mode:'simulation',limits,now};
 const run=(o={},f=files)=>inspectGhostCollection(seed,f,{...args,...o});
 await test('archive et FIT indépendants lus une fois dans inventaire',async()=>{const r=await run();return r.read.primary===3&&r.read.alternate===1&&r.candidate.id===idB&&r.primaryProvenanceVerified&&r.originalsPreserved});
 await test('original historique exact si indépendant exclu',async()=>{const r=await run({used:[idB]});return r.candidate.id===idA&&r.candidate.source==='cyclocoach'});
 await test('relief excessif exclu',async()=>{const r=await run({used:[idA,idB]});return r.candidate===null&&r.rejected['ascent-outside-envelope']===1});
 await test('aucune sélection si enveloppe incompatible',async()=>{const r=await run({limits:{...limits,distanceKm:[20,30]}});return r.candidate===null&&r.read.primary===3&&r.inspected===0});
 await test('doublon refusé par catalogue',()=>reject(()=>run({},[...files,files[0]])));
 await test('interruption sans résultat',async()=>{let active=true;return reject(()=>run({active:()=>active,progress:n=>{if(n===2)active=false}}))});
 await test('diagnostic sans trace ni empreintes',async()=>{const r=await run(),s=JSON.stringify(publicSummary(r));return ![idA,idB,idC].some(x=>s.includes(x))&&!['lat','lon','points','trace','activityId','candidate','date','source'].some(k=>s.includes(JSON.stringify(k)+':'))&&!r.activePrescription});
 await test('mode réel refusé',()=>reject(()=>run({mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
