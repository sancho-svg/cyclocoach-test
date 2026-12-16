import {emptyLifecycle,appendLifecycle,replayLifecycle,publicSummary} from '../banc-r16d-cycle-rendezvous/lifecycle.mjs';
import {input} from '../banc-r14w-resultat-ftp/fixture.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const add=(r,event)=>appendLifecycle(r,{expectedRevision:r.revision,event:{mode:'simulation',...event}});
function make({road=false,guided=false}={}){
 const a=input(road),start=631065600000+a.messages[0].fields[2]*1000,date=localDay(start),month=date.slice(0,7),now=start+86400000;
 const planning={schema:'R11Q-planning-preview-v1',asOf:date,activePrescription:false,plannedSlots:1,rows:[{date,slot:'candidate',status:'available',editable:true,requiresDayReview:true}]},context={schema:'R10R-training-context-v1',activePrescription:false,caution:'no-reported-alert'};
 const p=add(emptyLifecycle(),{action:'preview',now:start-2000,planning,context,assessmentReady:!guided});
 const s=add(p,{action:'start',now:start-1000,planId:a.plan.id,method:guided?null:a.plan.method,startOffsetS:guided?null:a.plan.startOffsetS,durationS:guided?null:a.plan.durationS});
 const event=guided?{action:'settle-guided',now,outcome:'complete',evidence:{source:'simulation-fixture',planId:a.plan.id,activityId:a.plan.activityId,endedAt:start+1800000,phaseHistoryVerified:true,completed:true,interrupted:false,safetyEvent:false}}:{action:'settle-ftp',now,binding:{source:'simulation-fixture',planId:a.plan.id,activityId:a.plan.activityId,method:a.plan.method,startOffsetS:a.plan.startOffsetS,durationS:a.plan.durationS,date,month},assessment:a};
 return {p,s,event};
}
import {openFixture,dropFixture,readFixture,appendFixture} from './store.mjs';
export async function runBrowserTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const name='cyclocoach-r16e-fixture-lifecycle',a=make(),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);let db;
 const cmd=(rev,event)=>({expectedRevision:rev,event:{mode:'simulation',...event}});
 await dropFixture(name);
 try{
 db=await openFixture(name);
 await test('registre vierge',async()=>same(await readFixture(db),emptyLifecycle()));
 await test('premier aperçu et départ conservés',async()=>{const p=await appendFixture(db,cmd(0,a.p.events[0])),s=await appendFixture(db,cmd(1,a.s.events[1]));return p.postWriteVerified&&s.postWriteVerified&&same(await readFixture(db),a.s)});
 await test('annulation avant transaction du résultat',async()=>{let n=0;return await reject(()=>appendFixture(db,cmd(2,a.event),{active:()=>++n<4}))&&same(await readFixture(db),a.s)});
 await test('deux écritures concurrentes : un seul résultat',async()=>{const r=await Promise.allSettled([appendFixture(db,cmd(2,a.event)),appendFixture(db,cmd(2,a.event))]);return r.filter(x=>x.status==='fulfilled'&&x.value.postWriteVerified).length===1&&(await readFixture(db)).revision===3});
 await test('relecture après fermeture conserve résultats et départ',async()=>{db.close();db=await openFixture(name);const r=replayLifecycle(await readFixture(db));return r.attempts.length===1&&r.attempts[0].ftpWatts===190&&r.started===null});
 await test('ancienne révision refusée',()=>reject(()=>appendFixture(db,cmd(2,a.event))));
 await test('historique corrompu refusé',async()=>{await new Promise((ok,no)=>{const tx=db.transaction('events','readwrite'),st=tx.objectStore('events'),r=st.get('head');r.onsuccess=()=>st.put({...r.result,payload:r.result.payload+' '},'head');tx.oncomplete=ok;tx.onabort=tx.onerror=no});return await reject(()=>readFixture(db))});
 await test('base réelle et suppression réelle interdites',async()=>await reject(()=>openFixture('cyclocoach-r16b-declared-appointments-v1'))&&await reject(()=>dropFixture('cyclocoach-r16b-declared-appointments-v1')));
 }finally{db?.close();await dropFixture(name)}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
