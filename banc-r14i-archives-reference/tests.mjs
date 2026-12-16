import {inspectReferenceBundle,indexRequests,publicSummary} from './reader.mjs';
import {prepareBundle} from '../banc-r8f2-stockage/sources.mjs';
import {seal,hash} from '../banc-r8f2-stockage/storage.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';
import {referenceFixture} from './fixture.mjs';
function stored(name,raw){
 const n=new TextEncoder().encode(name),b=new Uint8Array(raw),l=30+n.length+b.length,c=46+n.length,out=new Uint8Array(l+c+22),v=new DataView(out.buffer),u16=(p,x)=>v.setUint16(p,x,true),u32=(p,x)=>v.setUint32(p,x,true),crc=crc32(b);
 u32(0,0x04034b50);u16(4,20);u32(14,crc);u32(18,b.length);u32(22,b.length);u16(26,n.length);out.set(n,30);out.set(b,30+n.length);
 u32(l,0x02014b50);u16(l+4,20);u16(l+6,20);u32(l+16,crc);u32(l+20,b.length);u32(l+24,b.length);u16(l+28,n.length);out.set(n,l+46);u32(l+c,0x06054b50);u16(l+c+8,1);u16(l+c+10,1);u32(l+c+12,c);u32(l+c+16,l);return out.buffer;
}
const hex=x=>Array.from(new Uint8Array(x),n=>n.toString(16).padStart(2,'0')).join('');
export function runPureTests(){
 const a='a'.repeat(64),b='b'.repeat(64),manifest={activities:[{id:a}]};
 const r={activityId:a,startOffsetS:600,durationS:1200,evidence:{activityId:a,source:'simulation-fixture'}};
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 test('requête primaire unique',()=>indexRequests(manifest,[r]).size===1);
 test('identifiant alternatif non inscrit refusé',()=>reject(()=>indexRequests(manifest,[{...r,activityId:b}])));
 test('deux demandes pour même activité refusées',()=>reject(()=>indexRequests(manifest,[r,r])));
 test('preuve de contexte non liée refusée',()=>reject(()=>indexRequests(manifest,[{...r,evidence:{...r.evidence,activityId:b}}])));
 test('fenêtre prédéfinie obligatoire',()=>reject(()=>indexRequests(manifest,[{...r,startOffsetS:0}])));
 return checks;
}
export async function runTests(){
 const checks=runPureTests(),test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const raw=referenceFixture({elapsed:1800,sub:6,grade:0}),id=await hash(raw),doc={format:'CycloCoach',version:1,settings:[],rides:[{id,fit:hex(raw)}]},json=new Blob([JSON.stringify(doc)]),zip=new Blob([stored('test.fit',raw)]),bundle=await prepareBundle(json,zip);
 const r={activityId:id,startOffsetS:600,durationS:1200,evidence:{activityId:id,source:'simulation-fixture',protocol:'steady-20min',setup:'bike-A',powerDevice:'meter-A',temperature:19,protocolAssociationVerified:true,heartSensorVerified:true,powerMeasured:true,calibrationVerified:true,conditionsVerified:true}};
 const now=Date.parse('2026-12-16T12:00:00Z'),run=(o={},b=bundle)=>inspectReferenceBundle(b,{mode:'simulation',requests:[r],now,...o});
 await test('FIT binaire décodé, CRC, SHA, primaire une seule fois',async()=>{const v=await run();return v.records.length===1&&v.records[0].workload===150&&v.records[0].heart===130&&v.summary.read.primary===1&&v.summary.read.alternate===1&&v.summary.allFitIntegrityVerified});
 await test('intégrité ne prouve pas provenance du capteur',async()=>{const v=await run({requests:[{...r,evidence:{...r.evidence,calibrationVerified:false}}]});return v.records.length===0&&v.summary.rejected['provenance-unconfirmed']===1&&!v.summary.provenanceQualifiedBeyondIntegrity});
 await test('archive rescellée contenant FIT substitué refusée',async()=>{const bad={...doc,rides:[{id,fit:hex(referenceFixture({elapsed:1801,sub:6,grade:0}))}]},b=await seal(new Blob([JSON.stringify(bad)]),bundle.zip,JSON.parse(bundle.index));return reject(()=>run({},b))});
 await test('archive altérée refusée',()=>reject(()=>run({}, {...bundle,zip:new Blob(['altered'])})));
 await test('annulation après lecture primaire : aucun résultat partiel',async()=>{let active=true;return reject(()=>run({active:()=>active,progress:n=>{if(n===1)active=false}}))});
 await test('aucune demande conserve vérification intégrale',async()=>{const v=await run({requests:[]});return v.records.length===0&&v.summary.read.primary===1&&v.summary.read.alternate===1});
 await test('diagnostic sans empreinte ni mesures personnelles',async()=>{const v=await run(),s=JSON.stringify(publicSummary(v));return !s.includes(id)&&!s.includes('"heart"')&&!s.includes('"trace"')&&v.summary.readOnly&&!v.summary.activeApplicationModified});
 await test('mode réel interdit',()=>reject(()=>run({mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
