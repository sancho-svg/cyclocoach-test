import {buildPlan} from './plan.mjs';
import {runTests as prior} from '../banc-r8c2-preuves/tests.mjs';
const id=n=>n.toString(16).padStart(64,'0');
const row=(n,i,kind='road',evidence='same')=>{let k=JSON.stringify([1000+i*100,20000,19000,30000,2,kind==='road'?7:6,kind]);return {id:id(n),kind,key:k,reviewKey:k,evidence,records:20};};
export function runNewTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},rejects=f=>{try{f();return false}catch{return true}};
 const a=row(1,1),b=row(2,1),c=row(3,2,'indoor');
 check('Identifiant CycloCoach conservé, original COROS associé sans écriture',()=>{let p=buildPlan([a],[b],[]);return p.activities[0].id===a.id&&p.activities[0].alternate.id===b.id&&p.summary.originalFilesRepresented===2&&!p.summary.persisted});
 check('Nouvelle activité COROS distincte',()=>{let p=buildPlan([a],[b,c],[]);return p.summary.plannedActivityEntries===2&&p.summary.additionalCoros===1&&p.summary.typeCounts.indoor===1});
 check('Empreinte binaire identique : une seule entrée',()=>buildPlan([a],[a],[]).summary.plannedActivityEntries===1);
 check('Conflit de relevés : deux entrées conservées et réserve',()=>{let p=buildPlan([a],[{...b,evidence:'different'}],[]);return p.summary.plannedActivityEntries===2&&!p.summary.planReviewable});
 check('Ambiguïté non résolue',()=>!buildPlan([a],[b,row(4,1)],[]).summary.planReviewable);
 check('Identifiants en double refusés',()=>rejects(()=>buildPlan([a,a],[b],[])));
 check('Sensations météo et séance gardent leur référence',()=>{let p=buildPlan([a],[b],[{id:'feelings',value:{[a.id]:{}}},{id:'weather',value:{[a.id]:{}}},{id:'sessions',value:[{rideId:a.id},{}]}]);return p.summary.referenceAudit.feelings===1&&p.summary.referenceAudit.weather===1&&p.summary.referenceAudit.sessions===1&&p.summary.referenceAudit.orphan===0});
 check('Référence orpheline signalée',()=>{let p=buildPlan([a],[b],[{id:'feelings',value:{[id(99)]:{}}}]);return p.summary.referenceAudit.orphan===1&&!p.summary.planReviewable});
 check('Catégorie de références non traitée mise en réserve',()=>!buildPlan([a],[b],[{id:'history',value:{}}]).summary.planReviewable);
 check('Chevauchement signalé sans dédupliquer automatiquement',()=>{let d=row(4,2);d.reviewKey=JSON.stringify([1105,20000,19000,40000,2,7,'road']);d.key=d.reviewKey;let p=buildPlan([a],[b,d],[]);return p.summary.overlappingEntries===1&&p.summary.plannedActivityEntries===2&&!p.summary.uniqueSessionsCertified});
 check('Diagnostic sans identifiants et sans autorisation de fusion',()=>{let p=buildPlan([a],[b,c],[]),s=JSON.stringify(p.summary);return !s.includes(a.id)&&!s.includes(b.id)&&!p.summary.mergeAuthorized&&!p.summary.restoreAuthorized&&!p.summary.learningEligible});
 check('Sources inchangées',()=>{let x=[a],y=[b,c],before=JSON.stringify([x,y]);buildPlan(x,y,[]);return before===JSON.stringify([x,y])});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
