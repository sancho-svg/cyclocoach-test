import {evolution,publicSummary} from './evolution.mjs';
const modes=['strict','provisional-interior','conditional-candidate','declared-only'],kinds=['road','indoor','virtual'];
function fixture(){const matrix=(files,secs,qualified)=>Object.fromEntries(kinds.map(k=>[k,Object.fromEntries(modes.map(m=>[m,k==='road'&&m==='provisional-interior'?{files,declaredTimerMs:secs*1000,heartSeconds:qualified,qualifiedSeconds:qualified}:{files:0,declaredTimerMs:0,heartSeconds:0,qualifiedSeconds:0}]))]));return {schema:'R9A-coach-context-v1',readOnly:true,periodBasis:'archived-anchor-not-current-calendar',ageDays:2,currentDayAligned:false,anchor:'2026-12-13',permissions:{prescription:false,recovery:false},periods:{7:matrix(2,7200,7200),28:matrix(5,18000,18000),42:matrix(6,21600,21600),all:matrix(7,25200,25200)}};}
export function runTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=f=>{try{f();return false}catch{return true}},g=c=>evolution(c??fixture()).groups.road['provisional-interior'];
 check('Périodes disjointes 7 / 21 / 14 jours',()=>{let x=g();return x.recent.files===2&&x.prior.files===3&&x.older.files===1&&x.prior.days===21&&x.older.days===14;});
 check('Comparaison normalisée par semaine',()=>g().recent.declaredMinutesPerWeek===120&&g().prior.declaredMinutesPerWeek===60&&g().relativeDeclaredVolumePercent===100);
 check('Absence de référence ne donne pas une hausse infinie',()=>{let x=evolution(fixture()).groups.road.strict;return x.relativeDeclaredVolumePercent===null&&x.recent.coveragePercent===null&&!x.coverageComparable;});
 check('Couverture comparable sans inférence physiologique',()=>g().coverageComparable&&evolution(fixture()).fitnessChangeInferred===false);
 check('Couverture insuffisante signalée',()=>{let c=fixture();for(const n of [7,28,42,'all'])c.periods[n].road['provisional-interior'].qualifiedSeconds-=4200;return !g(c).coverageComparable;});
 check('Fenêtres incohérentes refusées',()=>{let c=fixture();c.periods[28].road['provisional-interior'].files=1;return reject(()=>g(c));});
 check('Différence de couverture impossible refusée',()=>{let c=fixture();c.periods[7].road['provisional-interior'].qualifiedSeconds=3000;return reject(()=>g(c));});
 check('Modes distincts, aucune somme des qualifications',()=>evolution(fixture()).groups.road.strict.recent.files===0&&g().recent.files===2);
 check('Ancienneté conservée, aucun calcul de récupération',()=>evolution(fixture()).ageDays===2&&!evolution(fixture()).recoveryEstimated);
 check('Diagnostic sans dates ni valeurs sportives',()=>{let p=publicSummary(evolution(fixture())),s=JSON.stringify(p);return !s.includes('2026-12-13')&&!s.includes('declaredMinutes')&&!p.automaticAdaptation;});
 check('Prescription autorisée ou provenance inconnue refusée',()=>{let c=fixture();c.permissions.prescription=true;return reject(()=>evolution(c))&&reject(()=>evolution({...fixture(),schema:'unknown'}));});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
