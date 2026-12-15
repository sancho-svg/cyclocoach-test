import {auditEntry,summarizeAudit} from './audit.mjs';
function runNewTests(){
 const base={reason:'duration-mismatch',strictTimerVerified:false,differenceBand:'up-to-1s',timerHasFraction:true},gate={mode:'provisional-interior',reason:'compatible-with-quantization-model'},part={result:{declaredTimerMs:100500,observedSeconds:98,heartSeconds:98,inRangeSeconds:97}};
 const get=(d=base,g=gate,p=part,k='road')=>auditEntry(k,d,g,p),checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 check('Écart fractionnaire et observations cardiaques distingués',()=>{let x=get();return x.reason==='duration-mismatch'&&x.withQualified&&x.fraction&&x.coverage>0.9});
 check('Mode strict exact conservé',()=>get({...base,reason:'exact',strictTimerVerified:true,differenceBand:'exact'},{mode:'strict',reason:'exact'}).mode==='strict');
 check('Promotion incohérente refusée',()=>reject(()=>get(base,{mode:'strict',reason:'exact'})));
 check('Absence événements et absence de mesures distinguées',()=>{let x=get({...base,reason:'no-timer-events',differenceBand:null},{mode:'declared-only',reason:'no-timer-events'},{result:{...part.result,observedSeconds:0,heartSeconds:0,inRangeSeconds:0}});return x.reason==='no-timer-events'&&!x.withQualified&&x.coverage===0});
 check('Mesure sans chronomètre refusée',()=>reject(()=>get(base,{mode:'declared-only',reason:'outside-pilot-bound'})));
 check('Couverture hors durée refusée',()=>reject(()=>get(base,gate,{result:{...part.result,declaredTimerMs:1000}})));
 check('Mesure FC non qualifiée distinguée de FC absente',()=>{let x=get(base,gate,{result:{...part.result,inRangeSeconds:0}});return x.withHeart&&!x.withQualified});
 check('Répartition des modes par type',()=>{let r=summarizeAudit([get(),get(base,gate,part,'indoor')]);return r.activities===2&&r.modes['provisional-interior']===2&&r.byKind.road['provisional-interior']===1&&r.byKind.indoor['provisional-interior']===1});
 check('Classe de couverture 90 à 99 %',()=>summarizeAudit([get()]).coverageBands.from90to99===1);
 check('Inventaire vide : aucune activité inventée',()=>summarizeAudit([]).activities===0);
 check('Diagnostic agrégé sans dates ni durées individuelles',()=>{let r=JSON.stringify(summarizeAudit([get()]));return !r.includes('declaredTimerMs')&&!r.includes('100500')&&!r.includes('date')});
 check('Aucune promotion de mode et source intacte',()=>{let a=[get()],s=JSON.stringify(a);return !summarizeAudit(a).clockPromotionAuthorized&&s===JSON.stringify(a)});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export {runNewTests};
