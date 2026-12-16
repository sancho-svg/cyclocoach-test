import {openFixture,readFixture,initializeFixture,commitFixture,dropFixture,publicSummary} from './store.mjs';
import {emptyLedger} from '../banc-r14a-rendez-vous/appointments.mjs';
import {emptyGhostLedger} from '../banc-r18u-fantome-calendrier/calendar.mjs';
import {roadFixture} from '../banc-r17m-fantome-gps-lacunes/fixture.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
const ck=(b,m)=>{if(!b)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function runBrowserTests(){
 const name='cyclocoach-r18w-fixture-validation',date='2026-12-06',now=Date.parse(date+'T09:00:00Z');
 const a=roadFixture({elapsed:360,dx:6,grade:5,hr:135,cad:90}),b=roadFixture({start:1165399200+86400,elapsed:300,dx:7.2,speed:25.92,grade:5,hr:130,cad:90});
 const binding={source:'simulation-fixture',referenceKey:await hash(a),actualKey:await hash(b),cadenceRange:[89,91],heartCeiling:150};
 const ref={referenceKey:binding.referenceKey,date:'2026-12-05',simulationFixture:true,referenceApproved:false,originalIntegrity:true,exactWholeTrace:true,elapsedQualified:true,routeFeasible:true,trainingAppropriate:true,weatherReviewed:true,safetyReviewed:true,offlinePrepared:true,coachReviewed:true,pauseClass:'no-long-pause',preference:0};
 const planning={schema:'R11Q-planning-preview-v1',asOf:date,activePrescription:false,plannedSlots:1,rows:[{date,slot:'candidate',status:'available',editable:true,requiresDayReview:true}]},context={schema:'R10R-training-context-v1',activePrescription:false,caution:'no-reported-alert'};
 const input={planning,context,references:[ref]};
 const review={source:'simulation-fixture',exactRouteReviewed:true,sameDirection:true,sameStartFinish:true,weatherComparable:true,trafficComparable:true,surfaceComparable:true,effortContextComparable:true};
 const checks=[],test=async(name,f)=>{try{await f();checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const reject=async f=>{let rejected=false;try{await f()}catch{rejected=true}ck(rejected,'expected reject')};
 let db;const cmd=(kind,expectedRevision,time,input)=>({mode:'simulation',explicit:true,kind,expectedRevision,now:time,input});
 try{
  await dropFixture(name);db=await openFixture(name);
  await test('empty then initialize',async()=>{ck(await readFixture(db)===null,'not empty');const r=await initializeFixture(db,{mode:'simulation',explicit:true,now,ghostLedger:emptyGhostLedger({historyVerified:true}),monthlyLedger:emptyLedger({historyVerified:true,lastAssessment:{date:'2026-07-01',kind:'reference-no-power'}})});ck(r.committed&&r.postWriteVerified&&r.revision===0,'init')});
  await test('public database forbidden',async()=>reject(()=>openFixture('cyclocoach-r16b-declared-appointments-v1')));
  await test('preview transaction couples ledgers',async()=>{const r=await commitFixture(db,cmd('preview',0,now+1000,input));ck(r.postWriteVerified&&r.head.state.ghostLedger.months[0].state==='planned'&&r.head.state.monthlyLedger.months[0].state==='planned','preview')});
  await test('interruption after puts rolls back both stores',async()=>{const original=await readFixture(db);await reject(()=>commitFixture(db,cmd('start',1,now+2000,{referenceKey:binding.referenceKey,dayReview:true}),{abortBeforeCommit:true}));ck(same(await readFixture(db),original),'partial write')});
  await test('concurrent compare and swap only one transaction',async()=>{const c=cmd('start',1,now+3000,{referenceKey:binding.referenceKey,dayReview:true}),r=await Promise.allSettled([commitFixture(db,c),commitFixture(db,c)]);ck(r.filter(x=>x.status==='fulfilled').length===1,'concurrent commits');const h=await readFixture(db);ck(h.revision===2&&h.state.ghostLedger.months[0].state==='started'&&h.state.monthlyLedger.months[0].state==='started','head')});
  await test('stale revision refuses',async()=>reject(()=>commitFixture(db,cmd('preview',1,now+4000,input))));
  await test('reopen exact state',async()=>{const h=await readFixture(db);db.close();db=await openFixture(name);ck(same(await readFixture(db),h),'reopen')});
  await test('unfinished FIT cannot settle',async()=>{const h=await readFixture(db);await reject(()=>commitFixture(db,cmd('settle',2,Date.parse(date+'T09:30:00Z'),{date,binding,referenceRaw:a,actualRaw:b,review})));ck(same(await readFixture(db),h),'future session changed register')});
  await test('atomic FIT settlement and independent FTP',async()=>{const r=await commitFixture(db,cmd('settle',2,Date.parse(date+'T12:00:00Z'),{date,binding,referenceRaw:a,actualRaw:b,review}));ck(r.postWriteVerified&&r.head.state.ghostLedger.lastCompleted===date&&r.head.state.monthlyLedger.months[0].state==='completed'&&r.head.state.monthlyLedger.lastAssessment.date==='2026-07-01'&&r.head.state.history.length===1,'settlement');ck(!JSON.stringify(r.head).includes('referenceRaw'),'raw leaked')});
  await test('anonymous aggregate only',async()=>{const s=publicSummary(await readFixture(db));ck(s.generations===4&&s.attempts===1&&s.realDatabaseModified===false&&s.privateValuesExported===false&&!JSON.stringify(s).includes(binding.referenceKey),'summary')});
  await test('no write if cancellation predicate is false',async()=>{const h=await readFixture(db);await reject(()=>commitFixture(db,cmd('preview',3,Date.parse(date+'T13:00:00Z'),input),{active:()=>false}));ck(same(await readFixture(db),h),'changed')});
  await test('altered immutable generation detected',async()=>{await new Promise((ok,no)=>{const t=db.transaction('journal','readwrite'),st=t.objectStore('journal'),q=st.get('generation-000001');q.onsuccess=()=>{const row=q.result;row.state.ghostLedger.months[0].referenceKey='altered';st.put(row,'generation-000001')};t.oncomplete=ok;t.onerror=t.onabort=no});await reject(()=>readFixture(db))});
 }finally{db?.close();await dropFixture(name)}
 return {checks,total:checks.length,passed:checks.filter(x=>x.ok).length,simulationOnly:true,realDatabaseModified:false};
}
