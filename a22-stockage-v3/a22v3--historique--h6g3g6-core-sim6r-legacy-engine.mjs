// CORE-SIM1 — isolated deterministic state machine. No hardware or storage adapters.
export const REQUIRED=['route','maps','routing','voice','screen','storage'];
const freshFor={heart:5000,cadence:3000,gps:5000};
const copy=x=>JSON.parse(JSON.stringify(x));
const emptySignals=()=>Object.fromEntries(Object.keys(freshFor).map(k=>[k,{linked:false,value:null,at:null}]));
export const demoPrescription={id:'demo',version:1,flat:[93,96],climb:[89,91]};
export function initial(){return {mode:'simulation',phase:'closed',now:0,epoch:0,signals:emptySignals(),resources:Object.fromEntries(REQUIRED.map(k=>[k,false])),session:null,plan:null,nextId:1,events:[]};}
const validPlan=p=>p&&typeof p.id==='string'&&p.id.trim()!==''&&Number.isSafeInteger(p.version)&&p.version>0&&['flat','climb'].every(k=>Array.isArray(p[k])&&p[k].length===2&&p[k].every(x=>Number.isFinite(x)&&x>0&&x<=200)&&p[k][0]<=p[k][1]);
export function fresh(s,k){const v=s.signals[k];return !!v&&v.linked&&v.value!==null&&v.at!==null&&s.now>=v.at&&s.now-v.at<=freshFor[k];}
export function view(s){const sensors=fresh(s,'heart')&&fresh(s,'cadence');const ready=(s.inputOnly===true||sensors&&fresh(s,'gps'))&&REQUIRED.every(k=>s.resources[k])&&validPlan(s.plan);const target=fresh(s,'gps')?(s.signals.gps.value.grade < -1?null:s.plan?copy(s.plan[s.signals.gps.value.grade<=2?'flat':'climb']):null):null;return {sensors,ready,canStart:s.phase==='preparing'&&ready,canResume:['paused','interrupted'].includes(s.phase)&&ready,target,recording:s.phase==='active',coachEnabled:s.phase==='active'&&fresh(s,'cadence')&&fresh(s,'gps')&&target!==null&&s.signals.cadence.value>0};}
const eventTypes=['OPEN','TICK','LINK','MEASURE','RESOURCE','PLAN','START','PAUSE','INTERRUPT','VISIBLE','RESUME','FINISH','SAMPLE'];
export function dispatch(prev,e){
 const reject=reason=>({state:prev,ok:false,reason});
 if(!e||e.mode!=='simulation'||!eventTypes.includes(e.type))return reject('Événement non simulé ou inconnu');
 if(!Number.isSafeInteger(e.at)||e.at<prev.now)return reject('Horloge non monotone');
 const s=copy(prev); s.now=e.at;
 const live=['preparing','active','paused','interrupted'].includes(s.phase);
 const currentSession=()=>s.session&&e.sessionId===s.session.id;
 const scoped=['PLAN','START','PAUSE','INTERRUPT','VISIBLE','RESUME','FINISH','SAMPLE'];
 if(scoped.includes(e.type)&&(e.sessionId!==(s.session?.id??null)||e.epoch!==s.epoch))return reject('Événement hors séance ou ancienne génération');
 if(['LINK','MEASURE','RESOURCE'].includes(e.type)&&(!live||e.epoch!==s.epoch||s.session&&e.sessionId!==s.session.id))return reject('Événement d’une ancienne génération ou hors séance');
 if(s.phase==='interrupted'&&['LINK','MEASURE','RESOURCE'].includes(e.type)&&!s.session.visible)return reject('Page masquée');
 const updateGap=()=>{const gap=s.session.gaps.at(-1);if(gap&&gap.end===null)gap.end=s.now;};
 const resetSignals=()=>{s.epoch++;s.signals=emptySignals();};
 switch(e.type){
 case 'OPEN': if(!['closed','ended'].includes(s.phase))return reject('Déjà ouverte');s.phase='preparing';s.session=null;s.plan=null;s.resources=Object.fromEntries(REQUIRED.map(k=>[k,false]));resetSignals();break;
 case 'TICK':break;
 case 'RESOURCE':if(!REQUIRED.includes(e.key)||typeof e.value!=='boolean')return reject('Ressource invalide');s.resources[e.key]=e.value;break;
 case 'LINK':if(!Object.hasOwn(s.signals,e.key)||typeof e.value!=='boolean')return reject('Liaison invalide');if(s.signals[e.key].linked!==e.value)s.signals[e.key]={linked:e.value,value:null,at:null};break;
 case 'MEASURE':{
  const k=e.key,v=e.value;if(!Object.hasOwn(s.signals,k)||!s.signals[k].linked)return reject('Liaison absente');
  if(v!==null&&!(k==='gps'?v&&Number.isFinite(v.grade)&&Math.abs(v.grade)<=100&&v.quality==='good':Number.isFinite(v)&&v>=0&&v<=250&&(k!=='heart'||v>0)))return reject('Mesure invalide');
  s.signals[k]={linked:true,value:copy(v),at:s.now};break;}
 case 'PLAN':if(!['preparing','active','paused'].includes(s.phase)||!validPlan(e.plan))return reject('Prescription invalide ou état incompatible');
  if(s.plan&&(e.plan.id!==s.plan.id||e.plan.version!==s.plan.version+1||typeof e.reason!=='string'||!e.reason.trim()))return reject('Version ou motif invalide');
  s.plan=copy(e.plan);if(s.session)s.session.plans.push({at:s.now,reason:e.reason,plan:copy(s.plan)});break;
 case 'START':if(!view(s).canStart||e.voluntary!==true||e.sessionId!=null)return reject('Départ non autorisé');s.session={id:`SIM-${s.nextId++}`,start:s.now,end:null,visible:true,previousPhase:null,gaps:[],plans:[{at:s.now,reason:'départ',plan:copy(s.plan)}],samples:[]};s.phase='active';break;
 case 'PAUSE':if(s.phase!=='active')return reject('Pause impossible');s.phase='paused';if(s.inputOnly)resetSignals();break;
 case 'INTERRUPT':if(!['active','paused'].includes(s.phase))return reject('Interruption impossible');s.session.previousPhase=s.phase;s.session.visible=false;s.session.gaps.push({start:s.now,end:null,reason:'interruption simulée'});s.phase='interrupted';resetSignals();s.resources.screen=false;break;
 case 'VISIBLE':if(s.phase!=='interrupted'||s.session.visible)return reject('Retour non attendu');s.session.visible=true;break;
 case 'RESUME':if(!view(s).canResume||e.voluntary!==true||s.phase==='interrupted'&&!s.session.visible)return reject('Reprise non autorisée');if(s.phase==='interrupted')updateGap();s.phase='active';break;
 case 'SAMPLE':if(s.phase!=='active')return reject('Enregistrement inactif');if(s.session.samples.length&&s.now-s.session.samples.at(-1).at<1000)return reject('Échantillon trop proche');s.session.samples.push({at:s.now,heart:fresh(s,'heart')?s.signals.heart.value:null,cadence:fresh(s,'cadence')?s.signals.cadence.value:null,gps:fresh(s,'gps')?copy(s.signals.gps.value):null,planVersion:s.plan.version});break;
 case 'FINISH':if(s.phase==='ended'&&currentSession())return {state:prev,ok:true,reason:'Déjà terminée'};if(!['active','paused','interrupted'].includes(s.phase))return reject('Aucune séance à terminer');updateGap();s.session.end=s.now;s.phase='ended';resetSignals();s.resources.screen=false;break;
 }
 s.events.push({at:s.now,type:e.type,sessionId:s.session?.id??null});return {state:s,ok:true,reason:''};
}
export function testHarness(){let s=initial();return {get s(){return s;},send(type,extra={},delta=0){const r=dispatch(s,{type,at:s.now+delta,mode:'simulation',epoch:s.epoch,sessionId:s.session?.id??null,...extra});s=r.state;return r;}};}
export function prepare(h){h.send('OPEN');h.send('PLAN',{plan:demoPrescription});for(const k of REQUIRED)h.send('RESOURCE',{key:k,value:true});refresh(h);return h;}
export function refresh(h){for(const [key,value] of [['heart',136],['cadence',90],['gps',{grade:5,quality:'good'}]]){h.send('LINK',{key,value:true});h.send('MEASURE',{key,value});}}
export function runTests(){const out=[];const test=(name,fn)=>{const t=performance.now();try{if(!fn())throw Error('assertion');out.push({name,ok:true,durationMs:performance.now()-t});}catch(e){out.push({name,ok:false,error:String(e.message),durationMs:performance.now()-t});}};const active=()=>{const h=prepare(testHarness());h.send('START',{voluntary:true});return h;};
 test('Ouverture sans séance',()=>{const h=testHarness();h.send('OPEN');return h.s.phase==='preparing'&&!h.s.session;});
 test('Capteurs indépendants de l’enregistrement',()=>{const h=prepare(testHarness());return view(h.s).sensors&&!h.s.session&&!view(h.s).recording;});
 test('Deux mesures ≠ préparation complète',()=>{const h=testHarness();h.send('OPEN');refresh(h);return view(h.s).sensors&&!view(h.s).ready;});
 test('Mesure périmée rejetée pour le coaching',()=>{const h=active();h.send('TICK',{},3001);return !fresh(h.s,'cadence')&&!view(h.s).coachEnabled;});
 test('Départ volontaire et unique',()=>{const h=prepare(testHarness());return !h.send('START').ok&&h.send('START',{voluntary:true}).ok&&!h.send('START',{voluntary:true}).ok&&h.s.nextId===2;});
 test('Pause et reprise sans nouvelle séance',()=>{const h=active(),id=h.s.session.id;h.send('PAUSE');return !h.send('SAMPLE').ok&&h.send('RESUME',{voluntary:true}).ok&&h.s.session.id===id;});
 test('Interruption invalide les signaux et bloque la reprise',()=>{const h=active();h.send('INTERRUPT');return !view(h.s).sensors&&!h.send('RESUME',{voluntary:true}).ok&&!h.send('MEASURE',{key:'heart',value:130}).ok;});
 test('Lacune explicite sans remplissage',()=>{const h=active();h.send('SAMPLE');h.send('INTERRUPT',{},1000);h.send('VISIBLE',{},10000);h.send('RESOURCE',{key:'screen',value:true});refresh(h);h.send('RESUME',{voluntary:true});h.send('SAMPLE');return h.s.session.gaps[0].end-h.s.session.gaps[0].start===10000&&h.s.session.samples.length===2&&h.s.session.id==='SIM-1';});
 test('Fin sécurisée et idempotente',()=>{const h=active();h.send('FINISH');const end=h.s.session.end;return h.send('FINISH',{},1000).ok&&h.s.session.end===end&&!view(h.s).recording&&!h.s.resources.screen&&!h.send('SAMPLE').ok&&!view(h.s).sensors;});
 test('Rejet événement hors séance et ancienne génération',()=>{const h=active(),epoch=h.s.epoch;h.send('INTERRUPT');h.send('VISIBLE');return !h.send('MEASURE',{key:'heart',value:120,epoch}).ok&&!h.send('FINISH',{sessionId:'autre'}).ok;});
 test('Isolation réelle et fictive',()=>{const h=testHarness();return !h.send('OPEN',{mode:'real'}).ok&&h.s.phase==='closed';});
 test('Prescription unique versionnée et historique conservé',()=>{const h=active();h.send('SAMPLE');const p={...demoPrescription,version:2,climb:[85,87]};return !h.send('PLAN',{plan:p}).ok&&h.send('PLAN',{plan:p,reason:'essai'}).ok&&view(h.s).target.join()==='85,87'&&h.s.session.plans[0].plan.climb.join()==='89,91'&&h.s.session.samples[0].planVersion===1;});
 test('Valeur nulle distincte de zéro',()=>{const h=active();h.send('MEASURE',{key:'cadence',value:0});h.send('SAMPLE');h.send('MEASURE',{key:'cadence',value:null},1000);h.send('SAMPLE');return h.s.session.samples[0].cadence===0&&h.s.session.samples[1].cadence===null;});
 test('GPS invalide et correction désactivée',()=>{const h=active();h.send('LINK',{key:'gps',value:false});return view(h.s).target===null&&!view(h.s).coachEnabled&&!h.send('MEASURE',{key:'gps',value:{grade:5,quality:'bad'}}).ok;});
 test('Temps décroissant refusé',()=>{const h=active();h.send('TICK',{},5000);return !h.send('TICK',{},-1).ok;});
 test('Échantillonnage et absence de données périmées',()=>{const h=active();h.send('SAMPLE');return !h.send('SAMPLE',{},500).ok&&h.send('SAMPLE',{},6000).ok&&h.s.session.samples[1].heart===null;});
 test('Départ suivant distinct',()=>{const h=active();h.send('FINISH');prepare(h);h.send('START',{voluntary:true});return h.s.session.id==='SIM-2'&&h.s.session.samples.length===0;});
 test('Reprise demande une action volontaire',()=>{const h=active();h.send('PAUSE');return !h.send('RESUME').ok&&h.s.phase==='paused';});
 test('Ancien départ ou ancienne prescription refusés après nouvelle ouverture',()=>{const h=active(),old=h.s.epoch;h.send('FINISH');prepare(h);return !h.send('START',{voluntary:true,epoch:old}).ok&&!h.send('PLAN',{plan:demoPrescription,sessionId:'SIM-1'}).ok;});
 return out;}
