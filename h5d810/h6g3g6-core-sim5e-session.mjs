import {accumulator,MAX_SAMPLES} from './h6g3g6-core-sim5e-long.mjs';
import {durableReplay} from './h6g3g6-core-sim5e-durable.mjs';
import {context,journal} from './h6g3g6-core-sim5e-context.mjs';
// Adaptateur transactionnel : le moteur historique décide, IndexedDB conserve les deltas.
import {DB,open,uid} from './h6g3g6-core-sim5e-store.mjs';
import {initial,dispatch,prepare,refresh,REQUIRED,view} from './h6g3g6-core-sim5e-legacy-engine.mjs';
import {grid,validRange} from './h6g3g6-core-sim5e-range.mjs';
import {encode} from './h6g3g6-core-sim5e-security.mjs';
const names=['meta','activities','samples','plans','events'];
const empty=()=>({key:'state',mode:'simulation',revision:0,active:null,count:0});
const fail=m=>{throw Error(m)};
const copy=x=>structuredClone(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
export const openWork=()=>open(DB);
function transaction(db,mode,fn){return new Promise((ok,no)=>{let t,err,result;try{t=db.transaction(names,mode);t.oncomplete=()=>ok(result);t.onabort=()=>no(err??t.error??Error('Transaction annulée'));t.onerror=()=>{};const g=f=>()=>{try{f()}catch(e){err=e;t.abort()}};fn(t,v=>result=v,g)}catch(e){try{t?.abort()}catch{}no(e)}})}
export function read(db){return transaction(db,'readonly',(t,out,g)=>{const r=t.objectStore('meta').get('state');r.onsuccess=g(()=>{const m=r.result??empty();if(!m.active){out({meta:m,activity:null});return}const a=t.objectStore('activities').get(m.active);a.onsuccess=g(()=>{if(!a.result?.checkpoint)fail('Point de reprise absent');out({meta:m,activity:a.result})})})})}
// New simulation-only input boundary. Copy before asynchronous transaction.
export function checkedFrames(frames,n){if(!Array.isArray(frames)||frames.length!==n||n<1||n>120)fail('Lot fictif incohérent');return frames.map(f=>{if(!f||f.mode!=='simulation'||!Object.hasOwn(f,'heart')||!Object.hasOwn(f,'cadence')||!Object.hasOwn(f,'grade')||!(f.heart===null||Number.isFinite(f.heart)&&f.heart>=1&&f.heart<=250)||!(f.cadence===null||Number.isFinite(f.cadence)&&f.cadence>=0&&f.cadence<=220)||!(f.grade===null||Number.isFinite(f.grade)&&Math.abs(f.grade)<=25))fail('Mesure fictive invalide');return {mode:'simulation',heart:f.heart,cadence:f.cadence,grade:f.grade,...(Object.hasOwn(f,'coachContext')?{coachContext:context(f.coachContext)}:{})}})}
export function checkedPlan(p){if(!p||typeof p.id!=='string'||!p.id.trim()||!int(p.version)||p.version<1||!Array.isArray(p.grid)||p.grid.length!==8||p.grid[0]!==null||!p.grid.slice(1).every(validRange)||p.grid.slice(1).some(r=>r[1]>200))fail('Grille fictive invalide');return {id:p.id,version:p.version,grid:copy(p.grid),flat:copy(p.grid[1]),climb:copy(p.grid[4])}}
export function command(db,expected,action,{wall=Date.now(),abort=false,n=1,mode='simulation',frames,planInput,coachJournal}={}){
 if(mode!=='simulation'||!int(wall)||!int(expected)||!int(n)||n<1||n>120) return Promise.reject(Error('Commande fictive invalide'));
 const long=db.name.startsWith(DB+'.test.long.');const durable=long||db.name.startsWith(DB+'.test.durable.');let input=null,prescription=null,verifiedJournal=null;try{if(coachJournal!==undefined){if(action!=='finish'||!db.name.startsWith(DB+'.test.extended.'))fail('Journal réservé au banc étendu fictif');verifiedJournal=journal(coachJournal)}if(frames!==undefined){if(action!=='sample')fail('Lot hors échantillonnage');input=checkedFrames(frames,n)}if(planInput!==undefined){if(!['start','plan'].includes(action))fail('Prescription hors commande');prescription=checkedPlan(planInput);if(action==='start'&&prescription.version!==1)fail('Version de départ invalide')}}catch(e){return Promise.reject(e)}
 return transaction(db,'readwrite',(t,out,g)=>{const meta=t.objectStore('meta'),acts=t.objectStore('activities'),r=meta.get('state');r.onsuccess=g(()=>{const m=r.result??empty();if(m.mode!=='simulation'||m.revision!==expected)fail('Révision périmée ou mode incompatible');
 const apply=a=>{let s=a?copy(a.checkpoint):initial();let samples=[],plans=[],events=[];let id=a?.id;const priorAt=a?.lastAt??-1000,priorPlans=a?.planCount??0;
 if(a&&(!s||s.session?.id!==id||!int(a.savedWall)||wall<a.savedWall))fail('Point de reprise ou horloge incohérente');
 function send(type,extra={},delta=0){const result=dispatch(s,{type,at:s.now+delta,mode:'simulation',epoch:s.epoch,sessionId:s.session?.id??null,...extra});if(!result.ok)fail(result.reason);s=result.state;if(type==='START'){s.session.id=id;for(const e of s.events)e.sessionId=id;plans.push(copy(s.session.plans.at(-1)))}if(type==='PLAN'&&s.session)plans.push(copy(s.session.plans.at(-1)));if(type==='SAMPLE')samples.push(copy(s.session.samples.at(-1)));if(s.session&&['START','PLAN','PAUSE','INTERRUPT','VISIBLE','RESUME','FINISH'].includes(type))events.push(...s.events);s.events=[];if(s.session){s.session.samples=s.session.samples.slice(-1);s.session.plans=s.session.plans.slice(-1)}return result;}
 const h={get s(){return s},send};
 const elapsed=()=>Math.max(0,wall-a.savedWall);
 const advance=(minimum=0)=>{const d=Math.max(minimum,Math.floor(elapsed()/1000)*1000);if(d)send('TICK',{},d)};
 const step=f=>{send('TICK',{},1000);if(!f)refresh(h);else for(const [key,value] of [['heart',f.heart],['cadence',f.cadence],['gps',f.grade===null?null:{grade:f.grade,quality:'good'}]]){send('LINK',{key,value:value!==null});if(value!==null)send('MEASURE',{key,value})}send('SAMPLE')};
 if(action==='start'){if(a||m.active)fail('Séance déjà active');id=uid();if(prescription){send('OPEN');send('PLAN',{plan:prescription});for(const key of REQUIRED)send('RESOURCE',{key,value:true});refresh(h)}else prepare(h);send('START',{voluntary:true});send('SAMPLE');a={id,mode:'simulation',status:'active',count:0,lastAt:null,createdAt:wall,eventCount:0,planCount:0};m.active=id;}
 else {if(!a)fail('Aucune séance active');switch(action){
 case 'sample':if(s.phase!=='active')fail('Enregistrement inactif');for(let i=0;i<n;i++)step(input?.[i]);break;
 case 'plan':if(s.plan.grid&&!prescription)fail('Grille complète requise');if(s.phase!=='active')fail('Prescription : séance active requise');send('TICK',{},1000);send('PLAN',{plan:prescription??{...s.plan,version:s.plan.version+1,climb:s.plan.version%2?[85,87]:[89,91]},reason:'essai fictif'});refresh(h);send('SAMPLE');break;
 case 'pause':send('PAUSE');break;
 case 'recover':if(s.phase==='interrupted'){out({meta:m,activity:a,...(durable?{newNotices:[]}: {})});return}send('INTERRUPT');s.session.gaps.at(-1).reason='interruption constatée — cause indéterminée';advance();send('VISIBLE');break;
 case 'resume':if(!['paused','interrupted'].includes(s.phase))fail('Aucune reprise attendue');advance(s.now-(s.session.samples.at(-1)?.at??-1000)<2000?2000:0);for(const key of REQUIRED)send('RESOURCE',{key,value:true});refresh(h);send('RESUME',{voluntary:true});if(s.now-(s.session.samples.at(-1)?.at??-1000)<1000){send('TICK',{},1000);refresh(h)}send('SAMPLE');break;
 case 'finish':if(['paused','interrupted'].includes(s.phase))advance();send('FINISH');break;
 default:fail('Commande inconnue');}}
 const added=[];for(const [i,v] of samples.entries()){const row={...v,id,seq:a.count++,grade:v.gps?.grade??null,mode:'simulation',...(input&&Object.hasOwn(input[i],'coachContext')?{coachContext:input[i].coachContext}:{})};t.objectStore('samples').add(row);added.push(row);a.lastAt=v.at}
 for(const v of plans){if(v.plan.version!==a.planCount+1)fail('Version de prescription incohérente');a.planCount++;t.objectStore('plans').add({id,seq:v.plan.version,at:v.at,flat:v.plan.flat,climb:v.plan.climb,reason:v.reason,legacyPlan:v.plan,mode:'simulation'})}
 for(const v of events)t.objectStore('events').add({...v,id,seq:a.eventCount++});
 a.gaps=copy(s.session.gaps);a.savedWall=wall;a.phase=s.phase;
 if(action==='finish'){if(verifiedJournal!==null){if(verifiedJournal.some((x,i)=>x.at>a.lastAt||x.version>a.planCount||(i>0&&x.at<=verifiedJournal[i-1].at)))fail('Journal hors activité');a.coachJournal=verifiedJournal;}a.status='archived';a.end=s.session.end;delete a.checkpoint;m.active=null;m.count++;}else{a.checkpoint=s;}
 const commit=(newNotices=[])=>{if(action==='start')acts.add(a);else acts.put(a);m.revision++;meta.put(m);out({meta:m,activity:a,...(durable?{newNotices}: {})});if(abort)t.abort();};
 if(!durable){commit();return;}
 if(long){if(a.count>MAX_SAMPLES||a.planCount>10000)fail('Plafond du banc long');const old=a.coachState??null;if((old?.count??0)!==a.count-added.length||(old?.lastAt??-1000)!==priorAt||(old?.version??0)!==priorPlans)fail('Point de reprise incrémental manquant');const acc=accumulator(old);for(const row of added){const p=s.session.plans.at(-1);acc.push(row,{mode:'simulation',seq:p.plan.version,at:p.at,legacyPlan:p.plan})}const fresh=acc.drain();const prior=journal(a.coachJournal??[]);a.coachJournal=journal([...prior,...fresh]);if(action==='finish')delete a.coachState;else a.coachState=acc.snapshot();commit(fresh);return;}

 if(a.count>1000||a.planCount>1000)fail('Plafond du banc durable');
 const prior=journal(a.coachJournal??[]);let rows,ps;const calculate=()=>{if(!rows||!ps)return;const earlier=durableReplay(rows.slice(0,rows.length-samples.length),ps.slice(0,ps.length-plans.length));if(JSON.stringify(earlier.journal)!==JSON.stringify(prior))fail('Journal précédent non reproductible');const result=durableReplay(rows,ps);if(rows.length!==a.count||ps.length!==a.planCount||JSON.stringify(result.journal.slice(0,prior.length))!==JSON.stringify(prior)||result.journal.length<prior.length)fail('Historique du journal incohérent');a.coachJournal=result.journal;commit(result.journal.slice(prior.length));};
 const sr=t.objectStore('samples').getAll(IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]),1001);sr.onsuccess=g(()=>{rows=sr.result;calculate()});const pr=t.objectStore('plans').getAll(IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]),1001);pr.onsuccess=g(()=>{ps=pr.result;calculate()});
 };
 if(m.active){const q=acts.get(m.active);q.onsuccess=g(()=>{if(!q.result?.checkpoint)fail('Point de reprise absent');apply(q.result)})}else apply(null);
 })});}
// Export des archives terminées seulement, au format SIM4B conservé. Lecture bornée avant allocation.
export async function exportArchives(db){const data=await transaction(db,'readonly',(t,out,g)=>{let left=names.length,total=0;const x={};for(const k of names){const r=t.objectStore(k).count();r.onsuccess=g(()=>{total+=r.result;if(total>50000)fail('Capacité export dépassée');if(!--left){left=names.length;for(const n of names){const q=t.objectStore(n).getAll();q.onsuccess=g(()=>{x[n]=q.result;if(!--left)out(x)})}}})}});if(!data.meta.length)data.meta=[empty()];return encode({schema:'CORE-SIM4B-archive-1',mode:'simulation',data})}
export const status=a=>a?{phase:a.phase,id:a.id,samples:a.count,plans:a.planCount,events:a.eventCount,gaps:a.gaps,target:a.checkpoint?view(a.checkpoint).target:null}:null;
