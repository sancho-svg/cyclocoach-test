import {sportRows,diagnostic,lines} from './report.mjs';
import {inspectFiles} from './engine.mjs';
import {runTests as prior} from '../banc-r7h-conditionnel/tests.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
const g={slope:'5–6 %',cadence:'90–94',mode:'provisional-interior',gradeCell:null,heartCell:null,qualifiedDays:3,qualifiedSeconds:300,descriptiveAvailable:true,speedKmh:21.6,vam:1080,heart:130,vamPerHeart:8.31};
function makeReport(){const rows=sportRows([g]),s={files:3,filesWithCoarseObservations:3,filesWithFineObservations:3,coarseCandidates:0,coarseDisplayable:0,fineCandidates:0,fineDisplayable:0,independent:{coarse:{groups:1,observedOnThreeDates:1,displayable:1},fine:{groups:0,observedOnThreeDates:0,displayable:0}},sport:{coarse:rows,fine:[]}};return {schema:'R7I-local-report-v1',baseline:s,candidatesOnly:s,conditionalPool:s,clockPromotionAuthorized:false,learningEligible:false,gridChangeAuthorized:false,persisted:false};}
export function runNewTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},rejects=f=>{try{f();return false}catch{return true}};
 check('Groupes insuffisants masqués',()=>sportRows([{...g,descriptiveAvailable:false}]).length===0);
 check('Ordre pente et cadence, jamais classement de performance',()=>sportRows([{...g,cadence:'95–99',speedKmh:35},g])[0].cadence==='90–94');
 check('Plat : VAM et ratio absents',()=>sportRows([{...g,slope:'0 %',vam:null,vamPerHeart:null}])[0].vam===null);
 check('Moins de trois dates refusé',()=>rejects(()=>sportRows([{...g,qualifiedDays:2}])));
 check('FC absente refusée',()=>rejects(()=>sportRows([{...g,heart:null}])));
 check('Diagnostic sans aucune mesure sportive',()=>{let s=JSON.stringify(diagnostic(makeReport()));return !s.includes('21.6')&&!s.includes('1080')&&!s.includes('speedKmh')&&!s.includes('sport')});
 check('Trois scénarios explicitement séparés',()=>{let s=lines(makeReport());return s.includes('Référence R7F')&&s.includes('Candidats seuls — EXPÉRIMENTAL')&&s.includes('Modèle commun — EXPÉRIMENTAL')&&s.includes('Aucune cadence optimale')});
 check('Données insuffisantes visibles pour les pentes non renseignées',()=>lines(makeReport()).includes('11 % et + : données insuffisantes'));
 check('Divergence entre nombres et lignes refusée',()=>{let r=makeReport();r.baseline.sport.coarse=[];return rejects(()=>diagnostic(r))});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...runNewTests()];try{const files=Array.from({length:3},(_,i)=>{const b=qualifiedFixture({start:1165399200+i*86400,elapsed:360,timer:359.5,grade:5.2,cad:90});return {size:b.byteLength,arrayBuffer:async()=>b.slice(0)}});const r=await inspectFiles(files),d=diagnostic(r);checks.push({name:'Chaîne FIT complète : bilan local et export technique séparés',ok:r.conditionalPool.sport.coarse.length>0&&d.conditionalPool.independent.coarse.displayable===r.conditionalPool.sport.coarse.length&&!JSON.stringify(d).includes('sport')&&lines(r).includes('90–94 tr/min')});}catch(e){checks.push({name:'Chaîne FIT complète : bilan local et export technique séparés',ok:false,error:String(e)})}return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
