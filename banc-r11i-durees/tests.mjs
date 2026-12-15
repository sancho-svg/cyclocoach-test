import {durationReference,publicDuration} from './duration.mjs';
import {localInventory,localDay} from '../banc-r10h-local-calendar/local.mjs';
import {dayInventory} from '../banc-r10o-local-confirmations/ledger.mjs';
const now=Date.parse('2026-12-15T12:00:00Z'),epoch=631065600000;
const activity=(n,date,minutes,kind='road',extra={})=>({id:'ride'+n,primary:{source:'coros',id:n.toString(16).padStart(64,'0')},alternate:null,proof:'coros-only',kind,reviewKey:JSON.stringify([(Date.parse(date)-epoch)/1000,(extra.elapsed??minutes)*60000,minutes*60000,kind==='road'?1000000:null,2,0,kind])});
const catalog=(activities)=>({source:['a'.repeat(64),'b'.repeat(64),'c'.repeat(64)],manifest:{schema:'R8F-private-manifest-v1',activities}});
const fixtures=()=>[activity(1,'2026-12-08T10:00:00Z',60),activity(2,'2026-12-09T10:00:00Z',90),activity(3,'2026-12-10T10:00:00Z',120),activity(4,'2026-12-10T13:00:00Z',30,'indoor'),activity(5,'2026-12-11T13:00:00Z',45,'virtual')];
const get=(a=fixtures(),confirmed=[])=>{const c=catalog(a);return durationReference(dayInventory(c,now),localInventory(c,now),confirmed,now)};
export function runDurationTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 check('R11I : trois dates distinctes, médiane de durée déclarée',()=>get().windows[0].byKind.road.medianDeclaredMinutes===90);
 check('R11I : environnements distincts',()=>{let x=get().windows[0].byKind;return x.road.sessions===3&&x.indoor.sessions===1&&x.virtual.sessions===1});
 check('R11I : trois sorties le même jour ne font pas trois dates',()=>get([activity(1,'2026-12-08T08:00:00Z',30),activity(2,'2026-12-08T10:00:00Z',60),activity(3,'2026-12-08T12:00:00Z',90)]).windows[0].byKind.road.medianDeclaredMinutes===null);
 check('R11I : fenêtres ancrées à aujourd’hui, distinctes',()=>{let x=get([...fixtures(),activity(6,'2026-11-25T10:00:00Z',60)]);return x.windows.map(w=>w.byKind.road.sessions).join(',')==='3,4,4'});
 check('R11I : jour courant exclu même séance terminée',()=>get([...fixtures(),activity(6,'2026-12-15T08:00:00Z',60)]).uniqueSessionsInWindow===5);
 check('R11I : traversée de minuit comptée une fois',()=>{let x=get([activity(1,'2026-12-10T22:30:00Z',60)]);return x.uniqueSessionsInWindow===1&&x.windows[0].byKind.road.totalDeclaredMinutes===60});
 check('R11I : séance traversant la journée courante exclue',()=>get([activity(1,'2026-12-14T22:30:00Z',60)]).uniqueSessionsInWindow===0);
 check('R11I : temps écoulé différent du temps chronométré',()=>get([activity(1,'2026-12-10T10:00:00Z',45,'road',{elapsed:120})]).windows[0].byKind.road.totalDeclaredMinutes===45);
 check('R11I : historique vide non assimilé à zéro',()=>get([]).windows.every(w=>w.byKind.road.medianDeclaredMinutes===null&&w.byKind.road.totalDeclaredMinutes===null));
 check('R11I : absence de confirmation n’empêche pas description, ne prouve pas exhaustivité',()=>{let x=get();return x.windows[0].confirmedDays===0&&!x.windows[0].completeCalendar&&x.sampleIncompletePossible});
 check('R11I : confirmation explicite recensée',()=>get(fixtures(),['2026-12-08','2026-12-09']).windows[0].confirmedDays===2);
 check('R11I : confirmation du jour courant refusée',()=>reject(()=>get(fixtures(),[localDay(now)])));
 check('R11I : inventaire ou jeton divergent refusé',()=>{let c=catalog(fixtures()),s=dayInventory(c,now),i=localInventory(c,now);s.days['2026-12-08']=[];return reject(()=>durationReference(s,i,[],now))});
 check('R11I : durée incohérente refusée',()=>reject(()=>get([activity(1,'2026-12-10T10:00:00Z',120,'road',{elapsed:60})])));
 check('R11I : aucune durée privée exportée ni dose prescrite',()=>{let r=publicDuration(get());return !r.privateDurationValuesExported&&!r.individualDurationPrescribed&&!r.durationToleranceEstablished&&r.recordedDurationReferenceAvailable&&!JSON.stringify(r).includes('90')});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
