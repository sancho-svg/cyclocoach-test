import {summarizeAudit,inspectFiles,diagnostic} from './audit.mjs';
import {runTests as prior} from '../banc-r7d-historique/tests.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
function report(i,{mode='strict',duration=90,heart=132,heartSeconds=duration,gradeB=5}={}){
 const g={slope:'5–6 %',gradeCell:5,hrCell:130,heart:132,seconds:90,heartSeconds:90,blocks:4,speedKmh:20,vam:1000,sampleSufficientForDisplay:true};
 return {preview:{crcVerified:true,sha256:(i+1).toString(16).padStart(64,'0'),startMs:1800000000000+i*86400000,endMs:1800000360000+i*86400000,kind:'road'},cadences:{crcVerified:true,eligible:true,mode,strictTimerVerified:mode==='strict',summary:{groups:[{...g,cadence:'85–89'},{...g,cadence:'90–94',gradeCell:gradeB,heart,heartSeconds,seconds:duration,sampleSufficientForDisplay:duration>=60,speedKmh:22,vam:1100}]}}};
}
const analyze=(c,f=c,t=c.map(r=>({mode:r.cadences.mode,reason:'exact'})))=>summarizeAudit(c,f,t);
export async function runNewTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},rejects=f=>{try{f();return false}catch{return true}};
 await check('Paires grossières et fines admissibles',()=>{let a=analyze([report(0),report(1),report(2)]).audit;return a.stages.coarse.admissible===3&&a.stages.fine.admissible===3&&a.overview.fineDisplayable===1});
 await check('Pente fine différente : perte localisée',()=>{let a=analyze([report(0)],[report(0,{gradeB:5.5})]).audit;return a.stages.coarse.admissible===1&&a.stages.fine.sameSlopeAdjacentPairs===1&&a.stages.fine.sameFineCellPairs===0});
 await check('Durée insuffisante : étape identifiée',()=>{let a=analyze([report(0,{duration:59})]).audit.stages.coarse;return a.sameSlopeAdjacentPairs===1&&a.durationAndBlocks===0});
 await check('FC partielle : étape identifiée',()=>{let a=analyze([report(0,{heartSeconds:89})]).audit.stages.coarse;return a.durationAndBlocks===1&&a.fullHeart===0});
 await check('Écart FC : étape identifiée',()=>{let a=analyze([report(0,{heart:140})]).audit.stages.coarse;return a.fullHeart===1&&a.closeHeart===0});
 await check('Chronomètre refusé : motif conservé',()=>{let r=report(0,{mode:'declared-only'}),a=analyze([r],[r],[{mode:'declared-only',reason:'no-timer-events'}]).audit;return a.modes['declared-only']===1&&a.timerRefusals['no-timer-events']===1&&!a.overview.coarseCandidates});
 await check('Modes différents refusés',()=>rejects(()=>analyze([report(0)],[report(0,{mode:'provisional-interior'})])));
 await check('Export sans valeur sportive ni empreinte',()=>{let x=diagnostic(analyze([report(0),report(1),report(2)])),s=JSON.stringify(x);return x.audit.overview.coarseDisplayable===1&&!s.includes('sha256')&&!s.includes('speedKmh')&&!s.includes('heartFrom')&&!x.learningEligible&&!x.gridChangeAuthorized;});
 return checks;
}
export async function runTests(){
 const checks=[...(await prior()).checks,...await runNewTests()];
 try{const files=Array.from({length:4},(_,i)=>{const b=qualifiedFixture({start:1165399200+i*86400,elapsed:360,grade:5.2,edit:p=>({...p,cad:p.i<180?89:92}),events:i!==3});return {size:b.byteLength,arrayBuffer:async()=>b.slice(0)}});
 const r=await inspectFiles(files),a=r.audit;checks.push({name:'Chaîne FIT binaire : comparaison et motif chronomètre',ok:r.files===4&&a.modes.strict===3&&a.modes['declared-only']===1&&a.timerRefusals['no-timer-events']===1&&a.overview.fineDisplayable>0});}catch(e){checks.push({name:'Chaîne FIT binaire : comparaison et motif chronomètre',ok:false,error:String(e)})}
 return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length};
}
