// R4-P0: prototype isolé. Données fictives uniquement; aucune E/S, voix ou activation.
const copy = structuredClone;
const fail = message => { throw new Error(message); };
const require = (condition, message) => { if (!condition) fail(message); };
const integer = (x, min, max) => Number.isSafeInteger(x) && x >= min && x <= max;
const id = x => typeof x === 'string' && /^fixture-[a-zA-Z0-9_-]{1,80}$/.test(x);
const hash = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const exact = (x, keys) => x !== null && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).sort().join(',') === [...keys].sort().join(',');
const MAX = 86400;
function canonical(x) {
 if (x === null || typeof x === 'string' || typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x))) return JSON.stringify(x);
 if (Array.isArray(x)) return '[' + x.map(canonical).join(',') + ']';
 require(x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype, 'Valeur non canonique');
 return '{' + Object.keys(x).sort().map(k => JSON.stringify(k)+':'+canonical(x[k])).join(',') + '}';
}
async function digest(x) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(x)))),b=>b.toString(16).padStart(2,'0')).join(''); }
function validateRoute(r) { require(exact(r,['id','sha256','direction'])&&id(r.id)&&hash(r.sha256)&&['forward','reverse'].includes(r.direction),'Route/sens invalide'); }
function validateContext(c) { require(exact(c,['mode','sessionId','prescriptionId','route','profileVersion'])&&c.mode==='simulation'&&id(c.sessionId)&&id(c.prescriptionId)&&id(c.profileVersion),'Contexte fictif requis'); validateRoute(c.route); }
function validatePlan(p) {
 require(exact(p,['route','profileVersion','phases'])&&id(p.profileVersion)&&Array.isArray(p.phases)&&p.phases.length>0&&p.phases.length<=40,'Plan invalide'); validateRoute(p.route);
 const ids=new Set();let total=0;
 for(const a of p.phases){require(exact(a,['id','seconds','cadence'])&&id(a.id)&&!ids.has(a.id)&&integer(a.seconds,1,MAX),'Phase invalide');ids.add(a.id);total+=a.seconds;
  require(a.cadence===null||(Array.isArray(a.cadence)&&a.cadence.length===2&&a.cadence.every(x=>integer(x,1,220))&&a.cadence[0]<=a.cadence[1]),'Cible invalide');}
 require(total<=MAX,'Durée excessive');
}
function same(a,b){return canonical(a)===canonical(b);}
function phaseAt(s){let offset=s.active-s.revision.effectiveActiveSeconds;for(const p of s.revision.plan.phases){if(offset<p.seconds)return {phaseId:p.id,target:copy(p.cadence),remaining:p.seconds-offset};offset-=p.seconds;}return {phaseId:null,target:null,remaining:null};}
function reference(s){const p=phaseAt(s);return {sessionId:s.context.sessionId,prescriptionId:s.context.prescriptionId,revision:s.revision.version,revisionHash:s.revision.sha256,route:copy(s.context.route),profileVersion:s.context.profileVersion,phaseId:p.phaseId,epoch:s.epoch};}
function snapshot(s){const p=phaseAt(s);const ref=reference(s);return copy({mode:'simulation',lifecycle:s.lifecycle,activeSeconds:s.active,reference:ref,target:s.lifecycle==='running'?p.target:null,plannedPhase:p.phaseId,revisionHistory:s.revisions,intervals:s.intervals,samples:s.samples,unknownGaps:s.gaps,activated:false,officialScore:null});}
async function revision(s,p,version,at,seq,reason){validatePlan(p);require(same(p.route,s.context.route)&&p.profileVersion===s.context.profileVersion,'Prescription d’un autre parcours/sens/profil');require(version===s.revisions.length+1,'Version non consécutive');const body={prescriptionId:s.context.prescriptionId,sessionId:s.context.sessionId,version,at,seq,effectiveActiveSeconds:s.active,reason,previous:s.revision?.sha256??null,plan:copy(p)};const r={...body,sha256:await digest(body)};s.revisions.push(r);s.revision=r;}
function advance(s,seconds){require(s.lifecycle==='running'&&integer(seconds,1,MAX)&&s.active+seconds<=MAX,'Roulage invalide');let left=seconds;while(left){const p=phaseAt(s),n=p.remaining===null?left:Math.min(left,p.remaining),ref=reference(s);s.intervals.push({from:s.active,to:s.active+n,reference:ref,kind:p.phaseId===null?'outside':'prescribed'});s.active+=n;left-=n;}}
async function apply(s,e){
 require(exact(e,['seq','at','type','payload'])&&e.seq===s.seq+1&&integer(e.at,0,4102444800000)&&e.at>=s.at,'Ordre événement invalide ou tardif');
 const p=e.payload;require(s.lifecycle!=='stopped','Séance clôturée');
 // Horloge fictive : tout intervalle en roulage doit être déclaré ROLL ou GAP.
 if(s.lifecycle==='running'&&e.type!=='ROLL'&&e.type!=='GAP')require(e.at===s.at,'Intervalle non qualifié : déclarer ROLL ou GAP');
 if(s.lifecycle==='suspended'&&['RESUME','STOP'].includes(e.type)&&e.at>s.at)s.gaps.push({from:s.at,to:e.at});
 if(e.type==='START'){require(s.lifecycle==='ready'&&exact(p,['plan','voluntary'])&&p.voluntary===true,'Départ volontaire unique requis');await revision(s,p.plan,1,e.at,e.seq,'initiale');s.lifecycle='running';s.epoch++;}
 else {require(s.lifecycle!=='ready','Séance non démarrée');switch(e.type){
 case 'ROLL':require(exact(p,['seconds'])&&integer(p.seconds,1,MAX)&&p.seconds*1000===e.at-s.at,'Durée explicite incohérente');advance(s,p.seconds);break;
 case 'PAUSE':require(exact(p,[])&&s.lifecycle==='running','Pause invalide');s.lifecycle='paused';s.epoch++;break;
 case 'GAP':require(exact(p,[])&&s.lifecycle==='running','Lacune invalide');s.gaps.push({from:s.at,to:e.at});s.lifecycle='suspended';s.epoch++;break;
 case 'RESUME':require(exact(p,['confirmed'])&&p.confirmed===true&&['paused','suspended'].includes(s.lifecycle),'Reprise non confirmée');s.lifecycle='running';s.epoch++;break;
 case 'REVISE':require(exact(p,['version','reason','plan'])&&['running','paused'].includes(s.lifecycle)&&typeof p.reason==='string'&&p.reason.trim().length>0&&p.reason.length<=240,'Révision non motivée');await revision(s,p.plan,p.version,e.at,e.seq,p.reason);s.epoch++;break;
 case 'SAMPLE':require(exact(p,['reference','cadence'])&&s.lifecycle==='running'&&same(p.reference,reference(s))&&(p.cadence===null||integer(p.cadence,0,220)),'Mesure périmée ou invalide');s.samples.push({at:e.at,seq:e.seq,activeSeconds:s.active,reference:copy(p.reference),cadence:p.cadence});break;
 case 'STOP':require(exact(p,[]),'Arrêt invalide');s.lifecycle='stopped';s.epoch++;break;
 default:fail('Type inconnu');}}
 s.seq=e.seq;s.at=e.at;
}
async function rebuild(context,events){validateContext(context);require(Array.isArray(events)&&events.length<=10000,'Journal invalide');const s={context:copy(context),seq:0,at:0,active:0,lifecycle:'ready',epoch:0,revisions:[],revision:null,intervals:[],samples:[],gaps:[]};let head=await digest({schema:'R4-P0-v1',context});for(const item of events){require(exact(item,['event','previous','sha256'])&&item.previous===head,'Chaîne rompue');const calculated=await digest({event:item.event,previous:head});require(calculated===item.sha256,'Empreinte invalide');await apply(s,item.event);head=calculated;}return {s,head};}
export async function createJournal(context,archive=null,trustedHead=null){
 const c=copy(context);let events=[];
 if(archive!==null){require(exact(archive,['schema','context','events','head'])&&archive.schema==='R4-P0-v1'&&same(archive.context,c)&&hash(trustedHead)&&archive.head===trustedHead,'Archive ou ancre non confirmée');events=copy(archive.events);}
 let current=await rebuild(c,events);if(archive!==null)require(current.head===trustedHead,'Ancre non concordante');
 let busy=false;
 return Object.freeze({async append(e,expectedHead){require(!busy,'Écriture concurrente refusée');busy=true;try{require(expectedHead===current.head,'Révision du journal périmée');const event=copy(e),entry={event,previous:current.head,sha256:await digest({event,previous:current.head})};const next=[...events,entry];const checked=await rebuild(c,next);events=next;current=checked;return snapshot(current.s);}finally{busy=false;}},
 get head(){return current.head;},view(){require(current.s.revision!==null,'Départ requis');return snapshot(current.s);},export(){return copy({schema:'R4-P0-v1',context:c,events,head:current.head});},
 voiceStillCurrent(ref){return current.s.lifecycle==='running'&&phaseAt(current.s).target!==null&&same(ref,reference(current.s));},
 report(binding){const s=current.s;require(s.lifecycle==='stopped'&&exact(binding,['sessionId','head'])&&binding.sessionId===c.sessionId&&binding.head===current.head,'Association à la séance non confirmée');return copy({reference:reference(s),revisions:s.revisions,activeSeconds:s.active,prescribedSeconds:s.intervals.filter(x=>x.kind==='prescribed').reduce((n,x)=>n+x.to-x.from,0),outsideSeconds:s.intervals.filter(x=>x.kind==='outside').reduce((n,x)=>n+x.to-x.from,0),intervals:s.intervals,samples:s.samples,unknownGaps:s.gaps,officialScore:null,activated:false});}});
}
