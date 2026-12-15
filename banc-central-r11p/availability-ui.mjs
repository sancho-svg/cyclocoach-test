// R11P — explicit availability is a separate constraint, never medical clearance.
import {REAL,emptyAvailability,availabilityView,publicAvailability,readAvailability,openAvailability,writeAvailability} from '../banc-r11n-disponibilites/availability.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)};
export function readExisting({active=()=>true}={}){
 ck(active(),'Lecture interrompue');
 return new Promise((ok,no)=>{const r=indexedDB.open(REAL);let missing=false,blocked=false;
 r.onupgradeneeded=e=>{missing=e.oldVersion===0;r.transaction.abort()};
 r.onblocked=()=>{blocked=true;no(Error('Base occupée'))};
 r.onerror=()=>{if(!blocked){if(missing&&active())ok(emptyAvailability());else no(Error('Lecture refusée'))}};
 r.onsuccess=async()=>{const db=r.result;try{if(blocked)return;db.onversionchange=()=>db.close();ck(active()&&db.version===1&&db.objectStoreNames.contains('availability'),'Registre non admissible');const l=await readAvailability(db);ck(active(),'Lecture interrompue');ok(l)}catch(e){no(e)}finally{db.close()}};
 });
}
export async function inspectAvailability(opts){try{return await readExisting(opts)}catch{return null}}
export function overview(l,now){
 return l===null?{availabilityRead:false,availableDays:null,unavailableDays:null,unknownDays:null,selectionDatesExported:false,confirmedRestInferred:false}:publicAvailability(l,now);
}
export function todayStatus(l,now){return l===null?'unavailable-read':availabilityView(l,now).days.find(d=>d.today).status}
export function gateScenario(l,candidate,now,compute){
 if(!['recovery','cadence','endurance'].includes(candidate))return compute();
 const status=todayStatus(l,now);
 if(status==='available')return compute();
 return {lines:['Scénario de durée non calculé : '+(status==='unavailable'?'jour déclaré indisponible.':status==='unknown'?'jour non renseigné dans tes disponibilités.':'registre de disponibilités non lisible.'),'Le résultat de prudence reste inchangé.'],report:{durationScenarioEvaluated:false,durationScenarioAvailable:false,scenarioPhaseTotalsValid:false,individualDurationPrescribed:false,privateDurationValuesExported:false,availabilityScenarioBlocked:true}};
}
export async function saveSelection(l,command,{active=()=>true,now=()=>Date.now()}={}){
 ck(l!==null&&command.expectedRevision===l.revision&&active(),'Sélection à relire');
 const db=await openAvailability();
 try{const saved=await writeAvailability(db,command,{active,now});const again=await readAvailability(db);ck(active()&&availabilityView(again,now()).asOf===command.asOf&&JSON.stringify(saved)===JSON.stringify(again),'Écriture éventuellement terminée : relire');return again}finally{db.close()}
}
export function runIntegrationTests(){
 const now=Date.parse('2026-12-15T12:00:00Z'),empty=emptyAvailability(),available={...empty,revision:1,days:[{date:'2026-12-15',available:true}]},busy={...available,days:[{date:'2026-12-15',available:false}]};
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 check('R11P : disponibilité inconnue bloque le calcul de durée',()=>{let calls=0,x=gateScenario(empty,'cadence',now,()=>{calls++});return calls===0&&x.report.availabilityScenarioBlocked});
 check('R11P : indisponibilité explicite et erreur de lecture bloquent',()=>[busy,null].every(l=>gateScenario(l,'endurance',now,()=>{throw Error('interdit')}).report.availabilityScenarioBlocked));
 check('R11P : jour disponible permet seulement un aperçu',()=>{let x={report:{activePrescription:false}};return gateScenario(available,'cadence',now,()=>x)===x});
 check('R11P : sécurité et repos jamais masqués par le calendrier',()=>['stop','rest','review','unavailable'].every(k=>gateScenario(null,k,now,()=>k)===k));
 check('R11P : registre illisible distinct de registre vide',()=>!overview(null,now).availabilityRead&&overview(empty,now).unknownDays===13);
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
