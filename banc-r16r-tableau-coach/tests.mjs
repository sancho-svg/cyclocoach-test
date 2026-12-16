import {previewOrdinaryDay} from '../banc-r15j-duree-calendrier/ordinary.mjs';
import {input,journal} from '../banc-r14m-reservation/fixtures.mjs';
import {localInventory,localDay} from '../banc-r10h-local-calendar/local.mjs';
import {dayInventory,emptyLedger as emptyConfirmation,applySelection} from '../banc-r10o-local-confirmations/ledger.mjs';
import {emptyLedger} from '../banc-r14a-rendez-vous/appointments.mjs';
import {setAvailability} from '../banc-r11n-disponibilites/availability.mjs';
const DAY=86400000,EPOCH=631065600000;
function fixture({kind='road',confirm=true,todayRide=false,heavy=false,recentGap=false}={}){
 const a=input(),now=a.now,date=localDay(now),end=Date.parse(date+'T00:00:00Z');
 const activities=[];
 for(let i=0;i<43;i++){
  if(recentGap&&i===40)continue;
  if(i===42?!todayRide:i%2!==0&&!(heavy&&i===41))continue;
  const start=end+(i-42)*DAY+8*3600000,minutes=kind==='road'?85:45;
  activities.push({primary:{source:'coros',id:(i+1).toString(16).padStart(64,'0')},alternate:null,proof:'coros-only',kind,reviewKey:JSON.stringify([(start-EPOCH)/1000,minutes*60000,minutes*60000,kind==='road'?3000000:null,2,kind==='road'?7:6,kind])});
 }
 const catalog={source:['a','b','c'].map(x=>x.repeat(64)),manifest:{schema:'R8F-private-manifest-v1',activities}},inv=localInventory(catalog,now),snapshot=dayInventory(catalog,now),c={schema:'R10M-conditional-load-v1',strictUnchanged:true,calendarConfirmed:false,imputed:false,activePrescription:false,rows:inv.rows.map((r,i)=>{const value=r.overlaps?(heavy&&i===41?80:20):null;return {date:r.date,todayOpen:i===42,recordedSessions:r.overlaps,strictLower:value,strictUpper:value,lower:value,upper:value}})};
 let ledger=emptyConfirmation();
 if(confirm)ledger=applySelection(ledger,snapshot,{expectedRevision:0,source:snapshot.source,asOf:date,attestation:'all-cycling-sessions-recorded-in-local-days',dates:inv.rows.slice(0,42).map(r=>r.date)});
 a.availability=setAvailability(a.availability,{asOf:date,expectedRevision:a.availability.revision,explicit:true,selected:[date,new Date(end+2*DAY).toISOString().slice(0,10),new Date(end+5*DAY).toISOString().slice(0,10)]},now);
 // The ordinary slot must not be used by a second special appointment.
 a.ledger={...emptyLedger({historyVerified:true,lastAssessment:{date:'2026-07-01',kind:'reference-no-power'}}),revision:1,months:[{month:date.slice(0,7),kind:'guided',state:'completed',date:date.slice(0,7)+'-01',reason:null,result:null}]};
 return {mode:'simulation',calendar:{c,inv,snapshot,ledger,activities:inv.activities},input:a,goal:'endurance',environment:kind,conditions:{source:'simulation-fixture',date,environment:kind,environmentQualified:true,routeQualified:true,weather:'safe'}};
}



import {emptyAvailability} from '../banc-r11n-disponibilites/availability.mjs';
function make(n=14,opts={}){
 const x=fixture({...opts,confirm:false,recentGap:true}),c=x.calendar;
 c.ledger=applySelection(c.ledger,c.snapshot,{expectedRevision:0,source:c.snapshot.source,asOf:c.snapshot.asOf,attestation:'all-cycling-sessions-recorded-in-local-days',dates:c.inv.rows.slice(42-n,42).map(r=>r.date)});
 return {calendar:{...c,confirmationStorePresent:true},journal:{present:true,value:x.input.journal},availability:{present:true,value:x.input.availability},now:x.input.now};
}
import {buildCoachContext} from '../banc-r16c-contexte-rendezvous/context.mjs';
import {emptyRegister,declareHistory} from '../banc-r16a-registre-rendezvous/register.mjs';
import {dashboardModel,diagnostic} from './model.mjs';
function context(a=make(),registerRead={present:false,register:emptyRegister()}){return buildCoachContext({history:a,registerRead,now:a.now})}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const run=a=>dashboardModel(context(a),a.now);
 test('historique partiel affiché sans imputation',()=>{const r=run(make());return r.coverage.confirmed===14&&r.coverage.unknown===28&&!r.coverage.completeDailyTrend});
 test('durées distinctes route et intérieur',()=>{const r=run(make());return r.duration[2].road.median===85&&r.duration[2].indoor.median===null});
 test('aucune prescription, même historique complet',()=>{const r=run(make(42));return r.rows.every(x=>x.slot!=='candidate')&&!r.activePrescription});
 test('indisponibilité conservée',()=>{const a=make();a.availability.value=setAvailability(a.availability.value,{asOf:localDay(a.now),expectedRevision:a.availability.value.revision,explicit:true,selected:[]},a.now);return run(a).rows.find(x=>x.today).slot==='unavailable'});
 test('alerte de santé explicite',()=>{const a=make();a.journal.value=journal([[0,{health:'warning'}]]);return run(a).caution.includes('avis médical')});
 test('registre absent sans échéance inventée',()=>{const r=run(make());return r.appointment.indicativeReviewDate===null&&r.appointment.verifiedFTP===null});
 test('déclaration facultative affichée sans watts',()=>{const a=make(),r=declareHistory(emptyRegister(),{explicit:true,expectedRevision:0,status:'declared-assessment',date:'2026-06-16',method:'reference-no-power'},a.now),m=dashboardModel(context(a,{present:true,register:r}),a.now);return m.appointment.indicativeReviewDate==='2026-12-16'&&m.appointment.verifiedFTP===null});
 test('intégrations manquantes visibles',()=>run(make()).missing.length===4);
 test('contexte actif refusé',()=>{const a=make(),r=context(a);r.activePrescription=true;return reject(()=>dashboardModel(r,a.now))});
 test('diagnostic sans dates, état de santé ni durées',()=>{const a=make(),m=run(a),d=diagnostic(m);return !JSON.stringify(d).includes('2026')&&!Object.hasOwn(d,'duration')&&!Object.hasOwn(d,'caution')&&!Object.hasOwn(d,'appointment')&&!d.localHistoryRead});
 return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length};
}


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

 export async function seedBrowserFixture(){
  if(globalThis.location?.hostname!=='127.0.0.1')throw Error('loopback-fixture-only');
  const {openDB:openArchive,addCandidate}=await import('../banc-r8f2-stockage/storage.mjs');
  const {openDB:openCollection,append}=await import('../banc-r9k-storage/store.mjs');
  const raw=referenceFixture({elapsed:1800,sub:6,grade:0}),extra=referenceFixture({start:1165399200+7200,elapsed:1800,sub:7,grade:5,power:65535}),id=await hash(raw);
  const doc={format:'CycloCoach',version:1,settings:[{id:'profile',value:{rest:60,max:180,threshold:150}}],rides:[{id,fit:hex(raw)}]},bundle=await prepareBundle(new Blob([JSON.stringify(doc)]),new Blob([stored('test.fit',raw)]));
  const a=await openArchive();try{await addCandidate(a,bundle)}finally{a.close()}
  const b=await openCollection(undefined,{create:true});try{await append(b,bundle,[new Blob([extra])])}finally{b.close()}
 }
