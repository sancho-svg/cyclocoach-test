
import {prepareBundle} from '../banc-r8f2-stockage/sources.mjs';
import {seal,hash} from '../banc-r8f2-stockage/storage.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';
import {referenceFixture} from '../banc-r14i-archives-reference/fixture.mjs';
function stored(name,raw){
 const n=new TextEncoder().encode(name),b=new Uint8Array(raw),l=30+n.length+b.length,c=46+n.length,out=new Uint8Array(l+c+22),v=new DataView(out.buffer),u16=(p,x)=>v.setUint16(p,x,true),u32=(p,x)=>v.setUint32(p,x,true),crc=crc32(b);
 u32(0,0x04034b50);u16(4,20);u32(14,crc);u32(18,b.length);u32(22,b.length);u16(26,n.length);out.set(n,30);out.set(b,30+n.length);
 u32(l,0x02014b50);u16(l+4,20);u16(l+6,20);u32(l+16,crc);u32(l+20,b.length);u32(l+24,b.length);u16(l+28,n.length);out.set(n,l+46);u32(l+c,0x06054b50);u16(l+c+8,1);u16(l+c+10,1);u32(l+c+12,c);u32(l+c+16,l);return out.buffer;
}
const hex=x=>Array.from(new Uint8Array(x),n=>n.toString(16).padStart(2,'0')).join('');
import {inspectCandidates,inspectLocalCandidates,publicSummary} from './reader.mjs';
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const raw=referenceFixture({elapsed:1800,sub:6,grade:0}),extra=referenceFixture({start:1165399200+7200,elapsed:1800,sub:7,grade:5,power:65535}),id=await hash(raw),eid=await hash(extra),doc={format:'CycloCoach',version:1,settings:[],rides:[{id,fit:hex(raw)}]},bundle=await prepareBundle(new Blob([JSON.stringify(doc)]),new Blob([stored('test.fit',raw)])),files=[new Blob([extra])];
 const run=(o={},b=bundle,f=files)=>inspectCandidates(b,f,{ids:[id,eid],...o});
 await test('deux activités uniques dans trois fichiers binaires',async()=>{const r=await run();return r.inventory.length===2&&r.read.primary===2&&r.read.alternate===1});
 await test('FIT indépendant sélectionné par empreinte',async()=>{const r=await run({ids:[eid]});return r.candidates.length===1&&r.candidates[0].id===eid&&r.candidates[0].kind==='road'});
 await test('FIT archive sélectionné par empreinte',async()=>{const r=await run({ids:[id]});return r.candidates[0].kind==='indoor'&&r.candidates[0].counts.power>0});
 await test('absence de puissance non remplacée par watts',async()=>{const r=await run({ids:[eid]});return r.candidates[0].counts.power===0&&r.candidates[0].ftpWatts===null});
 await test('horloge stricte ne prouve pas protocole',async()=>{const r=await run();return r.candidates.every(x=>x.strictTimer&&x.continuous20minWindowPresent&&!x.protocolVerified&&!x.assessmentEligible)});
 await test('inventaire sans sélection',async()=>{const r=await run({ids:[]});return r.inventory.length===2&&r.candidates.length===0});
 await test('identifiant inconnu refusé',()=>reject(()=>run({ids:['f'.repeat(64)]})));
 await test('identifiant dupliqué refusé',()=>reject(()=>run({ids:[id,id]})));
 await test('archive corrompue refusée',()=>reject(()=>run({}, {...bundle,zip:new Blob(['altered'])})));
 await test('annulation sans résultat partiel',async()=>{let active=true;return reject(()=>run({active:()=>active,progress:n=>{if(n===1)active=false}}))});
 await test('diagnostic sans empreinte, date, mesure ou trace',async()=>{const r=await run(),p=publicSummary(r),s=JSON.stringify(p);return !s.includes(id)&&!s.includes(eid)&&!Object.hasOwn(p,'date')&&!Object.hasOwn(p,'counts')&&!Object.hasOwn(p,'inventory')&&!Object.hasOwn(p,'candidates')&&!p.assessmentEligible&&!p.privateValuesExported});
 await test('lecture réelle sans action explicite refusée',()=>reject(()=>inspectLocalCandidates({explicit:false})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}

 // Only the isolated loopback browser used by CI can populate these test databases.
 export async function seedBrowserFixture(){
  if(globalThis.location?.hostname!=='127.0.0.1')throw Error('loopback-fixture-only');
  const {openDB:openArchive,addCandidate}=await import('../banc-r8f2-stockage/storage.mjs');
  const {openDB:openCollection,append}=await import('../banc-r9k-storage/store.mjs');
  const raw=referenceFixture({elapsed:1800,sub:6,grade:0}),extra=referenceFixture({start:1165399200+7200,elapsed:1800,sub:7,grade:5,power:65535}),id=await hash(raw);
  const doc={format:'CycloCoach',version:1,settings:[],rides:[{id,fit:hex(raw)}]},bundle=await prepareBundle(new Blob([JSON.stringify(doc)]),new Blob([stored('test.fit',raw)]));
  const a=await openArchive();try{await addCandidate(a,bundle)}finally{a.close()}
  const b=await openCollection(undefined,{create:true});try{await append(b,bundle,[new Blob([extra])])}finally{b.close()}
 }
