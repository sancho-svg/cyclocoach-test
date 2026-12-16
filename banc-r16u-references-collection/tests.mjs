import {reviewCollectionEvidence,inspectReferenceCollection} from './reader.mjs';
import {referenceFixture} from '../banc-r14i-archives-reference/fixture.mjs';
import {roadFixture} from '../banc-r14j-preuves-environnements/road-fixture.mjs';
import {prepareBundle} from '../banc-r8f2-stockage/sources.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {crc32,directory,extract} from '../banc-r8b-sources/zip.mjs';
import {now,feel,fixture} from '../banc-r14e-synthese-forme/load-fixture.mjs';
import {indoor} from '../banc-r14e-synthese-forme/performance-fixture.mjs';
const DAY=86400000,E=631065600000;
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
const road={kind:'road-speed',protocol:'road-reference',setup:'bike-A',durationS:1200,cadence:90,temperature:19,workload:21.6,headwind:10,crosswind:0,surface:'dry',trace:{length:7200,coverage:1,samples:Array.from({length:201},(_,i)=>({lat:49+(3600+i*36)/111194.9266,lon:.2}))}};
function weather(day){const h=day/1000;return {source:'era5-open-meteo',simulation:true,integrityVerified:true,cells:new Map([['49,0.25',{hourly_units:{time:'unixtime',temperature_2m:'°C',precipitation:'mm',wind_speed_10m:'km/h',wind_direction_10m:'°',wind_gusts_10m:'km/h'},hourly:{time:[h,h+3600],temperature_2m:[19,19],precipitation:[0,0],wind_speed_10m:[10,10],wind_direction_10m:[0,0],wind_gusts_10m:[20,20]}}]])}}
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const files=[],rides=[],requests=[];
 for(const [i,age] of [8,11,14,17,22,26,30,34].entries()){
  for(const kind of ['indoor','road']){
   const day=now-age*DAY-(kind==='road'?7200000:0),start=(day-E)/1000;
   const raw=kind==='indoor'?referenceFixture({start,elapsed:1800,sub:6,grade:0,hr:i<4?130:138}):roadFixture({start,elapsed:1800,sub:7,grade:0,hr:i<4?145:135});
   const id=await hash(raw);files.push(raw);rides.push({id,fit:hex(raw)});
   const evidence={activityId:id,source:'simulation-fixture',protocol:kind==='indoor'?indoor.protocol:road.protocol,setup:'bike-A',powerDevice:'meter-A',temperature:19,protocolAssociationVerified:true,heartSensorVerified:true,powerMeasured:true,calibrationVerified:true,conditionsVerified:true,noDraftingConfirmed:true,surface:'dry'};
   requests.push({activityId:id,startOffsetS:600,durationS:1200,evidence,...(kind==='road'?{weatherArchive:weather(day)}:{})});
  }
 }
 const z=storedZip(files.slice(0,8));
 await test('ZIP de huit FIT binaires artificiels relu avec CRC',async()=>{const entries=directory(z);return entries.length===8&&hex((await extract(z,entries[7])).buffer)===hex(files[7])});
 const bundle=await prepareBundle(new Blob([JSON.stringify({format:'CycloCoach',version:1,settings:[],rides:rides.slice(0,8)})]),new Blob([z]));
 const independent=files.slice(8).map(x=>new Blob([x]));
 const run=(o={})=>reviewCollectionEvidence(bundle,independent,{mode:'simulation',requests,referenceByKind:{'indoor-power':indoor,'road-speed':road},trend:fixture(),feel,now,...o});
 await test('Chaîne complète 24 fichiers, 16 activités uniques, signaux contradictoires',async()=>{const r=await run();return r.collectionRead.primary===16&&r.collectionRead.alternate===8&&r.independentFITs===8&&!r.realReferenceHistoryQualified&&r.coverage.accepted===16&&r.cohorts['indoor-power'].comparison.comparison.delta===-8&&r.cohorts['road-speed'].comparison.comparison.delta===10&&r.interpretation==='discordant-environments'&&r.caution==='review-before-intensity'});
 await test('Météo retirée : huit références routières exclues',async()=>{const r=await run({requests:requests.map(q=>({...q,weatherArchive:undefined}))});return r.coverage.accepted===8&&r.coverage.excluded===8&&r.cohorts['road-speed'].comparison.comparison.direction==='insufficient'&&r.caution==='insufficient-context'});
 await test('Annulation au milieu de l’archive bloque le rapport',async()=>{let active=true;return reject(()=>run({active:()=>active,progress:n=>{if(n===8)active=false}}))});
 await test('Rapport final sans identifiant de FIT ni trace',async()=>{const r=await run(),s=JSON.stringify(r);return !rides.some(x=>s.includes(x.id))&&!s.includes('"trace"')&&!r.activePrescription&&!r.coordinatesExported});
 const inspect=(o={},f=independent)=>inspectReferenceCollection(bundle,f,{mode:'simulation',requests,now,...o});
 await test('sélection indépendante et source liées',async()=>{const r=await inspect({requests:requests.slice(8)});return r.records.length===8&&r.summary.read.primary===16&&r.catalogSource.length===3&&r.records.every(x=>requests.slice(8).some(q=>q.activityId===x.activityId))});
 await test('provenance capteur manquante exclut une référence indépendante',async()=>{const q=requests[8],r=await inspect({requests:[{...q,evidence:{...q.evidence,heartSensorVerified:false}}]});return r.records.length===0&&r.summary.rejected['provenance-unconfirmed']===1});
 await test('absence de requêtes ne fabrique pas une référence',async()=>{const r=await inspect({requests:[]});return r.records.length===0&&r.summary.read.primary===16&&!r.summary.provenanceQualifiedBeyondIntegrity});
 await test('sélection d’un FIT absent refusée',()=>reject(()=>inspect({requests:[{...requests[0],activityId:'f'.repeat(64),evidence:{...requests[0].evidence,activityId:'f'.repeat(64)}}]})));
 await test('doublon indépendant refusé',()=>reject(()=>inspect({},[...independent,independent[0]])));
 await test('preuve déclarative non simulée refusée',()=>reject(()=>inspect({requests:[{...requests[0],evidence:{...requests[0].evidence,source:'local'}}]})));
 await test('mode réel refusé',()=>reject(()=>inspect({mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
