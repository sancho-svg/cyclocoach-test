import {guidance,reviewContext,publicSummary} from './review.mjs';
import {runTests as prior} from '../banc-r8o-derive/tests.mjs';
import {runTests as a} from '../banc-r9a-contexte/tests.mjs';
import {runTests as b} from '../banc-r9b-actualisation/tests.mjs';
import {runTests as b2} from '../banc-r9b2-fit/tests.mjs';
import {runTests as c} from '../banc-r9c-evolution/tests.mjs';
const modes=['strict','provisional-interior','conditional-candidate','declared-only'],kinds=['road','indoor','virtual'];
function fixture(age=2){const m=Object.fromEntries(kinds.map(k=>[k,Object.fromEntries(modes.map(t=>[t,{files:0,declaredTimerMs:0,heartSeconds:0,qualifiedSeconds:0}]))]));return {schema:'R9A-coach-context-v1',readOnly:true,anchor:'2026-12-13',ageDays:age,currentDayAligned:age===0,periodBasis:'archived-anchor-not-current-calendar',permissions:{prescription:false,recovery:false,gridChange:false,learning:false,powerTransferToRoad:false},periods:{all:m,7:m,28:m,42:m},evidence:Object.fromEntries(modes.slice(0,3).map(t=>[t,{pairedFine:0,pairedGeneral:0,indoorDriftComparableRides:0,indoorPower60MinRides:0}]))};}
export function runNewTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=f=>{try{f();return false}catch{return true}};
 check('Historique ancien non utilisé comme calendrier actuel',()=>guidance(fixture()).notes[0].includes('2 jour')&&!guidance(fixture()).currentCalendarUseAuthorized);
 check('Même jour : exhaustivité non présumée',()=>guidance(fixture(0)).notes[0].includes('non garantie')&&!guidance(fixture(0)).currentCalendarUseAuthorized);
 check('Aucune comparaison fine : grille préservée',()=>guidance(fixture()).maintainExistingGrid&&guidance(fixture()).notes.some(n=>n.includes('Aucune comparaison fine')));
 check('Preuves supplémentaires sans apprentissage automatique',()=>{let x=fixture();x.evidence.strict.pairedFine=3;let g=guidance(x);return g.maintainExistingGrid&&!g.automaticPrescriptionAuthorized&&!g.automaticLearningAuthorized;});
 check('Puissance et récupération jamais transférées',()=>!guidance(fixture()).powerTransferToRoadAuthorized&&!guidance(fixture()).recoveryEstimated);
 check('Permissions divergentes et preuves incohérentes refusées',()=>{let x=fixture(),y=fixture();x.permissions.learning=true;y.evidence.strict.pairedFine=-1;return reject(()=>guidance(x))&&reject(()=>guidance(y));});
 check('Composition non mutante',()=>{let x=fixture(),s=JSON.stringify(x),r=reviewContext(x);return JSON.stringify(x)===s&&!r.activePlanModified&&!r.persisted;});
 check('Diagnostic sans contexte privé, dates, notes ou volumes',()=>{let p=publicSummary(reviewContext(fixture())),s=JSON.stringify(p);return !s.includes('2026-12-13')&&!s.includes('declaredMinutes')&&!s.includes('notes')&&!p.activePlanModified;});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...a().checks,...b().checks,...(await b2()).checks,...c().checks,...runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
