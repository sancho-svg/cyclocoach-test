// Adaptateur transactionnel : le moteur historique décide, IndexedDB conserve les deltas.
import {DB,open,uid} from './h6g3g6-core-sim4e1b-store.mjs';
import {initial,dispatch,prepare,refresh,REQUIRED,view} from './h6g3g6-core-sim4e1b-legacy-engine.mjs';
import {encode} from './h6g3g6-core-sim4e1b-security.mjs';
const names=['meta','activities','samples','plans','events'];
const empty=()=>({key:'state',mode:'simulation',revision:0,active:null,count:0});
const fail=m=>{throw Error(m)};
const copy=x=>structuredClone(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
export const openWork=()=>open(DB);
function transaction(db,mode,fn){return new Promise((ok,no)=>{let t,err,result;try{t=db.transaction(names,mode);t.oncomplete=()=>ok(result);t.onabort=()=>no(err??t.error??Error('Transaction annulée'));t.onerror=()=>{};const g=f=>()=>{try{f()}catch(e){err=e;t.abort()}};fn(t,v=>result=v,g)}catch(e){try{t?.abort()}catch{}no(e)}})}
export function read(db){return transaction(db,'readonly',(t,out,g)=>{const r=t.objectStore('meta').get('state');r.onsuccess=g(()=>{const m=r.result??empty();if(!m.active){out({meta:m,activity:null});return}const a=t.objectStore('activities').get(m.active);a.onsuccess=g(()=>{if(!a.result?.checkpoint)fail('Point de reprise absent');out({meta:m,activity:a.result})})})})}
export function command(db,expected,action,{wall=Date.now(),abort=false,n=1,mode='simulation'}={}){
 if(mode!=='simulation'||!int(wall)||!int(expected)||!int(n)||n<1||n>120) return Promise.reject(Error('Commande fictive invalide'));
 return transaction(db,'readwrite',(t,out,g)=>{const meta=t.objectStore('meta'),acts=t.objectStore('activities'),r=meta.get('state');r.onsuccess=g(()=>{const m=r.result??empty();if(m.mode!=='simulation'||m.revision!==expected)fail('Révision périmée ou mode incompatible');
 const apply=a=>{let s=a?copy(a.checkpoint):initial();let samples=[],plans=[],events=[];let id=a?.id;
 if(a&&(!s||s.session?.id!==id||!int(a.savedWall)||wall<a.savedWall))fail('Point de reprise ou horloge incohérente');
 function send(type,extra={},delta=0){const result=dispatch(s,{type,at:s.now+delta,mode:'simulation',epoch:s.epoch,sessionId:s.session?.id??null,...extra});if(!result.ok)fail(result.reason);s=result.state;if(type==='START'){s.session.id=id;for(const e of s.events)e.sessionId=id;plans.push(copy(s.session.plans.at(-1)))}if(type==='PLAN'&&s.session)plans.push(copy(s.session.plans.at(-1)));if(type==='SAMPLE')samples.push(copy(s.session.samples.at(-1)));if(s.session&&['START','PLAN','PAUSE','INTERRUPT','VISIBLE','RESUME','FINISH'].includes(type))events.push(...s.events);s.events=[];if(s.session){s.session.samples=s.session.samples.slice(-1);s.session.plans=s.session.plans.slice(-1)}return result;}
 const h={get s(){return s},send};
 const elapsed=()=>Math.max(0,wall-a.savedWall);
 const advance=()=>{const d=elapsed();if(d)send('TICK',{},d)};
 const step=()=>{send('TICK',{},1000);refresh(h);send('SAMPLE')};
 if(action==='start'){if(a||m.active)fail('Séance déjà active');id=uid();prepare(h);send('START',{voluntary:true});send('SAMPLE');a={id,mode:'simulation',status:'active',count:0,lastAt:null,createdAt:wall,eventCount:0,planCount:0};m.active=id;}
 else {if(!a)fail('Aucune séance active');switch(action){
 case 'sample':if(s.phase!=='active')fail('Enregistrement inactif');for(let i=0;i<n;i++)step();break;
 case 'plan':if(s.phase!=='active')fail('Prescription : séance active requise');send('TICK',{},1000);send('PLAN',{plan:{...s.plan,version:s.plan.version+1,climb:s.plan.version%2?[85,87]:[89,91]},reason:'essai fictif'});refresh(h);send('SAMPLE');break;
 case 'pause':send('PAUSE');break;
 case 'recover':if(s.phase==='interrupted'){out({meta:m,activity:a});return}send('INTERRUPT');s.session.gaps.at(-1).reason='interruption constatée — cause indéterminée';advance();send('VISIBLE');break;
 case 'resume':if(!['paused','interrupted'].includes(s.phase))fail('Aucune reprise attendue');advance();for(const key of REQUIRED)send('RESOURCE',{key,value:true});refresh(h);send('RESUME',{voluntary:true});if(s.now-(s.session.samples.at(-1)?.at??-1000)<1000){send('TICK',{},1000);refresh(h)}send('SAMPLE');break;
 case 'finish':if(['paused','interrupted'].includes(s.phase))advance();send('FINISH');break;
 default:fail('Commande inconnue');}}
 for(const v of samples){t.objectStore('samples').add({...v,id,seq:a.count++,grade:v.gps?.grade??null,mode:'simulation'});a.lastAt=v.at}
 for(const v of plans){if(v.plan.version!==a.planCount+1)fail('Version de prescription incohérente');a.planCount++;t.objectStore('plans').add({id,seq:v.plan.version,at:v.at,flat:v.plan.flat,climb:v.plan.climb,reason:v.reason,legacyPlan:v.plan,mode:'simulation'})}
 for(const v of events)t.objectStore('events').add({...v,id,seq:a.eventCount++});
 a.gaps=copy(s.session.gaps);a.savedWall=wall;a.phase=s.phase;
 if(action==='finish'){a.status='archived';a.end=s.session.end;delete a.checkpoint;m.active=null;m.count++;}else{a.checkpoint=s;}
 if(action==='start')acts.add(a);else acts.put(a);m.revision++;meta.put(m);out({meta:m,activity:a});if(abort)t.abort();
 };
 if(m.active){const q=acts.get(m.active);q.onsuccess=g(()=>{if(!q.result?.checkpoint)fail('Point de reprise absent');apply(q.result)})}else apply(null);
 })});}
// Export des archives terminées seulement, au format SIM4B conservé. Lecture bornée avant allocation.
export async function exportArchives(db){const data=await transaction(db,'readonly',(t,out,g)=>{let left=names.length,total=0;const x={};for(const k of names){const r=t.objectStore(k).count();r.onsuccess=g(()=>{total+=r.result;if(total>50000)fail('Capacité export dépassée');if(!--left){left=names.length;for(const n of names){const q=t.objectStore(n).getAll();q.onsuccess=g(()=>{x[n]=q.result;if(!--left)out(x)})}}})}});if(!data.meta.length)data.meta=[empty()];return encode({schema:'CORE-SIM4B-archive-1',mode:'simulation',data})}
export const status=a=>a?{phase:a.phase,id:a.id,samples:a.count,plans:a.planCount,events:a.eventCount,gaps:a.gaps,target:a.checkpoint?view(a.checkpoint).target:null}:null;
