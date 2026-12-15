// R10A — Experimental strategy ranking, no active prescription.
const check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const DAY=86400000, kinds=['road','indoor','virtual'],modes=['strict','provisional-interior','conditional-candidate','declared-only'];
const permissions=['prescription','recovery','gridChange','learning','powerTransferToRoad'];
const integer=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
function day(s){const t=Date.parse(s+'T00:00:00Z');check(typeof s==='string'&&Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s,'Date invalide');return t/DAY}
export function admit(r,asOf){
 const c=r?.context,h=r?.head;
 check(c?.schema==='R9A-coach-context-v1'&&c.readOnly===true&&h?.schema==='R9K-head-v1'&&Array.isArray(c.source)&&c.source.length===3&&c.source.every(x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x))&&same(h.catalog,c.source),'Provenance non reconnue');
 check(Object.keys(c.permissions??{}).length===5&&permissions.every(k=>c.permissions[k]===false),'Permission non autorisée');
 check(c.asOf===asOf&&integer(c.ageDays,0,100000)&&day(asOf)-day(c.anchor)===c.ageDays&&c.currentDayAligned===(c.ageDays===0)&&c.periodBasis==='archived-anchor-not-current-calendar','Contexte temporel divergent');
 let count=0;
 for(const k of kinds)for(const m of modes){
 let prev=null;for(const p of ['7','28','42','all']){
 const row=c.periods?.[p]?.[k]?.[m];
 check(row&&['files','declaredTimerMs','heartSeconds','qualifiedSeconds'].every(x=>integer(row[x],0,Number.MAX_SAFE_INTEGER))&&row.qualifiedSeconds<=row.heartSeconds&&row.heartSeconds*1000<=row.declaredTimerMs,'Couverture invalide');
 const pct=row.declaredTimerMs?100*row.qualifiedSeconds*1000/row.declaredTimerMs:null;
 check(pct===null?row.coveragePercent===null:Number.isFinite(row.coveragePercent)&&Math.abs(row.coveragePercent-pct)<1e-8,'Couverture divergente');
 if(prev)check(['files','declaredTimerMs','heartSeconds','qualifiedSeconds'].every(x=>row[x]>=prev[x]),'Périodes non emboîtées');prev=row;
 }count+=prev.files;
 }
 check(count===r.summary?.context?.activities&&count>0,'Inventaire divergent');
 for(const m of modes.slice(0,3)){const e=c.evidence?.[m];check(e&&['pairedFine','pairedGeneral','indoorDriftComparableRides','indoorPower60MinRides'].every(k=>integer(e[k],0,count)),'Preuves invalides')}
 return {activities:count,ageDays:c.ageDays,pairedFine:modes.slice(0,3).some(m=>c.evidence[m].pairedFine>0),drift:modes.slice(0,3).some(m=>c.evidence[m].indoorDriftComparableRides>0),historyComplete:false,recoveryEstimated:false,fitnessChangeInferred:false};
}
const rules=Object.freeze({
 rest:{title:'Repos',minutes:0,main:'Préserver la santé et la disponibilité',secondary:'Ne pas compenser une séance manquée'},
 recovery:{title:'Roulage souple',minutes:30,main:'Rester dans un effort très confortable',secondary:'Observer les sensations'},
 endurance:{title:'Endurance facile',minutes:60,main:'Maintenir un effort régulier et conversationnel',secondary:'Gestion de l’effort'},
 cadence:{title:'Coordination et cadence',minutes:45,main:'Pédaler souplement sans modifier la grille',secondary:'Préserver une intensité facile'}
});
export function rank(r,input){
 const asOf=input?.asOf,s=admit(r,asOf),d=day(asOf),target=day(input.date);
 check(target>=d&&target<d+14&&['road','indoor','unknown'].includes(input.environment)&&['safe','unsafe','unknown'].includes(input.weather)&&['endurance','cadence','general'].includes(input.goal),'Entrée de scénario invalide');
 check(input.fatigue===null||integer(input.fatigue,0,10),'Fatigue invalide');check([null,true,false].includes(input.pain)&&typeof input.available==='boolean'&&typeof input.previousPlanned==='boolean','Disponibilité ou ressenti invalide');
 check(target===d||(input.fatigue===null&&input.pain===null),'Ressenti du jour non transférable au futur');
 const blocked=!input.available||input.pain===true||input.fatigue>=8;
 const cautious=!blocked&&(input.fatigue===null||input.pain===null||input.fatigue>=5||input.previousPlanned||s.ageDays>2);
 const terrainBlocked=input.environment==='road'&&input.weather==='unsafe';
 const candidates=Object.entries(rules).map(([id,v])=>{
 let reason='',eligible=true,priority=0;
 if(id==='rest'){priority=blocked||terrainBlocked?100:10;reason=blocked?'Indisponibilité, douleur ou fatigue élevée déclarée.':terrainBlocked?'Conditions extérieures incompatibles.':'Alternative sans effort.'}
 else if(blocked||terrainBlocked){eligible=false;reason=blocked?'Ne pas proposer de roulage dans ce scénario.':'Sortie extérieure écartée.'}
 else if(input.environment==='unknown'||(input.environment==='road'&&input.weather==='unknown')){eligible=false;reason='Environnement ou conditions extérieures non vérifiés.'}
 else if(id==='recovery'){priority=cautious?80:30;reason=cautious?'Prudence liée aux informations du jour, à leur absence ou à la proximité d’une autre séance envisagée.':'Variante moins exigeante.'}
 else if(cautious){eligible=false;reason='Données du jour insuffisantes ou signal de prudence.'}
 else {priority=id===input.goal?70:id==='endurance'?60:45;reason=id===input.goal?'Objectif déclaré, sans prétendre à un déficit mesuré.':'Variante facile compatible avec le contexte déclaré.'}
 return {id,...v,eligible,priority,reason};
 }).sort((a,b)=>Number(b.eligible)-Number(a.eligible)||b.priority-a.priority||a.id.localeCompare(b.id));
 return {schema:'R10A-strategy-candidate-v1',date:input.date,selected:candidates.find(x=>x.eligible),alternatives:candidates.filter(x=>x.eligible).slice(1,3),excluded:candidates.filter(x=>!x.eligible),context:s,provisional:true,requiresDayReview:true,completePrescription:false,gridChangeAuthorized:false,learningAuthorized:false,activated:false,persisted:false};
}
export function week(r,{asOf,dates,environment,weather,goal,fatigue=null,pain=null}){
 const start=day(asOf),dow=new Date(asOf+'T00:00:00Z').getUTCDay(),monday=start-((dow+6)%7);
 check(Array.isArray(dates)&&dates.length<=14&&new Set(dates).size===dates.length,'Jours dupliqués ou invalides');
 let last=-Infinity;const plans=[];
 for(const date of [...dates].sort()){const n=day(date);check(n>=start&&n<monday+14,'Jour hors des deux semaines');const p=rank(r,{asOf,date,environment,weather:n===start?weather:'unknown',goal,available:true,previousPlanned:n-last===1,fatigue:n===start?fatigue:null,pain:n===start?pain:null});plans.push(p);if(p.selected.id!=='rest')last=n}
 return {schema:'R10A-week-preview-v1',plans,selectedDays:dates.length,automaticDuration:true,activated:false,persisted:false};
}
export function publicResult(p){return {schema:p.schema,selected:p.selected.id,alternatives:p.alternatives.map(x=>x.id),excluded:p.excluded.map(x=>x.id),activities:p.context.activities,historyComplete:false,recoveryEstimated:false,fitnessChangeInferred:false,requiresDayReview:true,completePrescription:false,gridChangeAuthorized:false,learningAuthorized:false,activated:false,persisted:false}}
