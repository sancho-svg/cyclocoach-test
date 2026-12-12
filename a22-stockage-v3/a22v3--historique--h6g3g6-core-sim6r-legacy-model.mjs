import {initial,dispatch,prepare,refresh,demoPrescription,REQUIRED,view,runTests as oldTests} from './a22v3--historique--h6g3g6-core-sim6r-legacy-engine.mjs';
export const KEY='cyclocoach.core-sim6r.legacy.primary', BACK=KEY+'.backup';
const clone=x=>JSON.parse(JSON.stringify(x));
const fail=m=>{throw Error(m)};
const int=x=>Number.isSafeInteger(x)&&x>=0;
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const plan=p=>obj(p)&&typeof p.id==='string'&&p.id.length>0&&int(p.version)&&p.version>0&&['flat','climb'].every(k=>Array.isArray(p[k])&&p[k].length===2&&p[k].every(x=>Number.isFinite(x)&&x>0&&x<=200)&&p[k][0]<=p[k][1]);
const gps=x=>obj(x)&&Number.isFinite(x.grade)&&Math.abs(x.grade)<=100&&x.quality==='good';
const measurement=(k,v)=>v===null||(k==='gps'?gps(v):Number.isFinite(v)&&v>=0&&v<=250&&(k!=='heart'||v>0));
function validateSession(s,ended,now){
 if(!obj(s)||!/^SIM-[1-9]\d*$/.test(s.id)||!int(s.start)||s.start>now||typeof s.visible!=='boolean'||(ended?(!int(s.end)||s.end<s.start||s.end>now):s.end!==null))fail('Séance invalide');
 const end=ended?s.end:now;
 if(!Array.isArray(s.plans)||!s.plans.length||s.plans.length>100||!Array.isArray(s.samples)||s.samples.length>500||!Array.isArray(s.gaps)||s.gaps.length>100)fail('Limite ou historique invalide');
 let last=s.start; const versions=new Map();let prev=null;
 for(const x of s.plans){if(!obj(x)||!int(x.at)||x.at<last||x.at>end||typeof x.reason!=='string'||!x.reason.trim()||!plan(x.plan)||prev&&(x.plan.id!==prev.id||x.plan.version!==prev.version+1))fail('Prescription invalide');last=x.at;prev=x.plan;versions.set(prev.version,x.at);}
 last=s.start-1000;for(const x of s.samples){if(!obj(x)||!int(x.at)||x.at<last+1000||x.at>end||!versions.has(x.planVersion)||versions.get(x.planVersion)>x.at||!['heart','cadence','gps'].every(k=>measurement(k,x[k])))fail('Échantillon invalide');last=x.at;}
 last=s.start;for(let i=0;i<s.gaps.length;i++){const g=s.gaps[i];if(!obj(g)||!int(g.start)||g.start<last||g.start>end||typeof g.reason!=='string'||(g.end===null?(ended||i!==s.gaps.length-1):(!int(g.end)||g.end<g.start||g.end>end)))fail('Lacune invalide');last=g.end??end;}
 for(const x of s.samples)if(s.gaps.some(g=>x.at>g.start&&x.at<(g.end??end)))fail('Échantillon dans une lacune');
}
export function blank(){return {schema:'CycloCoach-CORE-SIM2',mode:'simulation',revision:0,savedAt:0,nextId:1,active:null,archives:[]};}
export function validate(d){if(!obj(d)||d.schema!=='CycloCoach-CORE-SIM2'||d.mode!=='simulation'||!int(d.revision)||!int(d.savedAt)||!int(d.nextId)||d.nextId<1||!Array.isArray(d.archives)||d.archives.length>20)fail('Format incompatible');const ids=new Set();const add=s=>{if(ids.has(s.id)||Number(s.id.slice(4))>=d.nextId)fail('Doublon ou identifiant invalide');ids.add(s.id);};for(const s of d.archives){validateSession(s,true,s.end);add(s);}if(d.active!==null){const a=d.active;if(!obj(a)||a.mode!=='simulation'||!['active','paused','interrupted'].includes(a.phase)||!int(a.now)||!int(a.epoch)||a.nextId!==d.nextId||!obj(a.resources)||!REQUIRED.every(k=>typeof a.resources[k]==='boolean')||!obj(a.signals)||!Array.isArray(a.events)||a.events.length>3000||!plan(a.plan))fail('État actif invalide');validateSession(a.session,false,a.now);add(a.session);if(JSON.stringify(a.plan)!==JSON.stringify(a.session.plans.at(-1).plan))fail('Prescription centrale incohérente');for(const k of ['heart','cadence','gps']){const v=a.signals[k];if(!obj(v)||typeof v.linked!=='boolean'||!measurement(k,v.value)||!(v.at===null||int(v.at)&&v.at<=a.now)||(!v.linked&&(v.value!==null||v.at!==null)))fail('Signal invalide');}}
 return d;}
// Checksum for accidental corruption only, not authentication or encryption.
function checksum(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,'0');}
export function encode(d){validate(d);const payload=JSON.stringify(d);if(payload.length>750000)fail('Capacité de ce prototype atteinte');return JSON.stringify({format:'CORE-SIM2-envelope-1',payload,checksum:checksum(payload)});}
export function decode(raw){if(typeof raw!=='string'||raw.length>1500000)fail('Fichier absent ou trop volumineux');const e=JSON.parse(raw);if(e.format!=='CORE-SIM2-envelope-1'||typeof e.payload!=='string'||checksum(e.payload)!==e.checksum)fail('Intégrité incorrecte');return validate(JSON.parse(e.payload));}
export function read(storage){const raw=storage.getItem(KEY),backup=storage.getItem(BACK);if(raw===null&&backup===null)return {data:blank(),raw,backup,status:'empty'};try{return {data:decode(raw),raw,backup,status:'ok'};}catch(e){try{return {data:decode(backup),raw,backup,status:'backup'};}catch{fail('Sauvegardes illisibles : export brut ou effacement explicite uniquement');}}}
export function save(storage,expected,data,wall=Date.now()){if(storage.getItem(KEY)!==expected.raw||storage.getItem(BACK)!==expected.backup)fail('Stockage modifié ailleurs : actualiser');const d=clone(data);d.revision++;d.savedAt=wall;const raw=encode(d);if(expected.status==='ok'){storage.setItem(BACK,expected.raw);}storage.setItem(KEY,raw);return read(storage);}
export function repair(storage,expected,wall=Date.now()){if(expected.status!=='backup')fail('Aucun secours à restaurer');return save(storage,expected,recover(expected.data,wall),wall);}
export function imported(storage,expected,raw,wall=Date.now()){if(expected.status!=='empty')fail('Restauration refusée : stockage non vide');const d=decode(raw);return save(storage,expected,recover(d,wall),wall);}
function act(s,type,extra={},delta=0){const r=dispatch(s,{type,at:s.now+delta,mode:'simulation',epoch:s.epoch,sessionId:s.session?.id??null,...extra});if(!r.ok)fail(r.reason);return r.state;}
function harness(s){return {get s(){return s;},send(type,extra={},delta=0){s=act(s,type,extra,delta);return {ok:true,state:s};}};}
export function start(d){if(d.active||d.archives.length>=20)fail('Séance existante ou capacité atteinte');const h=harness({...initial(),nextId:d.nextId});prepare(h);h.send('START',{voluntary:true});h.send('SAMPLE');return {...d,nextId:h.s.nextId,active:h.s};}
export function updatePlan(d){if(!d.active)fail('Aucune séance');let s=d.active;s=act(s,'PLAN',{plan:{...s.plan,version:s.plan.version+1,climb:[85,87]},reason:'essai fictif'});s=act(s,'SAMPLE',{},1000);return {...d,active:s};}
export function recover(d,wall=Date.now()){if(!d.active)return d;const s=clone(d.active);const elapsed=wall-d.savedAt;if(!int(elapsed)||!int(s.now+elapsed))fail('Horloge système incohérente : récupération bloquée');if(s.phase!=='interrupted'){s.session.previousPhase=s.phase;s.session.gaps.push({start:s.now,end:null,reason:'rechargement : depuis dernier point sauvegardé'});}s.now+=elapsed;s.phase='interrupted';s.epoch++;s.session.visible=true;s.signals=initial().signals;s.resources=initial().resources;return {...d,active:s};}
export function resume(d){if(!d.active||d.active.phase!=='interrupted')fail('Aucune reprise attendue');if(d.active.session.previousPhase==='paused')fail('Séance précédemment en pause : terminer ou reprendre explicitement via ce prototype après validation');return resumeExplicit(d);}
export function resumeExplicit(d){if(!d.active||d.active.phase!=='interrupted')fail('Aucune reprise attendue');const h=harness(d.active);for(const key of REQUIRED)h.send('RESOURCE',{key,value:true});refresh(h);h.send('RESUME',{voluntary:true});const delta=Math.max(0,1000-(h.s.now-(h.s.session.samples.at(-1)?.at??-1000)));h.send('SAMPLE',{},delta);return {...d,active:h.s};}
export function finish(d){if(!d.active)fail('Aucune séance');const s=act(d.active,'FINISH');return {...d,active:null,archives:[...d.archives,s.session]};}
export function memory(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
export function runTests(){const out=oldTests();const test=(name,fn)=>{const t=performance.now();try{if(!fn())fail('assertion');out.push({name,ok:true,durationMs:performance.now()-t});}catch(e){out.push({name,ok:false,error:e.message,durationMs:performance.now()-t});}};const throws=f=>{try{f();return false;}catch{return true;}};const saved=()=>{const m=memory();return [m,save(m,read(m),start(blank()),1000)];};
 test('Sauvegarde et relecture',()=>{const [m,r]=saved();return read(m).data.active.session.id===r.data.active.session.id;});
 test('Récupération même séance et signaux invalidés',()=>{const [,r]=saved();const d=recover(r.data,31000);return d.active.session.id==='SIM-1'&&d.active.phase==='interrupted'&&!view(d.active).sensors&&!view(d.active).recording;});
 test('Lacune de récupération et reprise volontaire',()=>{const [,r]=saved();const d=resumeExplicit(recover(r.data,31000));return d.active.session.gaps[0].end-d.active.session.gaps[0].start===30000&&d.active.session.samples.length===2;});
 test('Historique V1/V2 après restauration',()=>{const [m,r]=saved();const q=save(m,r,updatePlan(r.data),2000);const d=recover(q.data,32000);return d.active.session.plans.map(x=>x.plan.version).join()==='1,2'&&d.active.session.samples.map(x=>x.planVersion).join()==='1,2';});
 test('Deux activités distinctes',()=>{const d=finish(start(finish(start(blank()))));return d.archives.map(x=>x.id).join()==='SIM-1,SIM-2'&&decode(encode(d)).archives.length===2;});
 test('Double départ refusé',()=>throws(()=>start(start(blank()))));
 test('Double fin refusée sans doublon',()=>throws(()=>finish(finish(start(blank())))));
 test('Intégrité : modification accidentelle',()=>throws(()=>decode(encode(blank()).replace('simulation','simulatioN'))));
 test('Données réelles refusées',()=>throws(()=>encode({...blank(),mode:'real'})));
 test('Identifiant dupliqué refusé',()=>{const d=finish(start(blank()));d.archives.push(d.archives[0]);return throws(()=>encode(d));});
 test('Sauvegarde principale corrompue : secours',()=>{const [m,r]=saved();save(m,r,updatePlan(r.data),2000);m.setItem(KEY,'bad');return read(m).status==='backup'&&read(m).data.active.session.plans.length===1;});
 test('Restauration du secours explicite',()=>{const [m,r]=saved();save(m,r,updatePlan(r.data),2000);m.setItem(KEY,'bad');return repair(m,read(m),3000).status==='ok';});
 test('Deux copies corrompues : refus',()=>{const m=memory();m.setItem(KEY,'bad');m.setItem(BACK,'bad');return throws(()=>read(m));});
 test('Restauration export dans espace vide',()=>{const m=memory();const d=finish(start(blank()));return imported(m,read(m),encode(d),1000).data.archives[0].id==='SIM-1';});
 test('Import sans écrasement',()=>{const [m,r]=saved();return throws(()=>imported(m,r,encode(blank())));});
 test('Écriture périmée détectée',()=>{const [m,r]=saved();save(m,r,updatePlan(r.data),2000);return throws(()=>save(m,r,r.data,3000));});
 test('Échec stockage non annoncé comme succès',()=>{const m=memory(),r=read(m);m.setItem=()=>fail('quota');return throws(()=>save(m,r,start(blank()),1000));});
 test('Horloge reculée : refus',()=>{const [,r]=saved();return throws(()=>recover(r.data,999));});
 test('Limite de 20 archives',()=>{let d=blank();for(let i=0;i<20;i++)d=finish(start(d));return throws(()=>start(d));});
 test('Mesure hors lacune et ancienne génération',()=>{const [,r]=saved();const d=recover(r.data,31000),s=d.active;return !dispatch(s,{type:'MEASURE',mode:'simulation',at:s.now,epoch:s.epoch-1,sessionId:s.session.id,key:'heart',value:130}).ok;});
 return out;}
