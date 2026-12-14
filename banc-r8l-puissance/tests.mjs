import {analyzePower,createPower,observePower,finishPower,publicReport} from './power.mjs';
import {runTests as prior} from '../banc-r8k-audit/tests.mjs';
const rows=(n,f=()=>150)=>Array.from({length:n},(_,i)=>({global:20,fields:{253:1000+i,7:f(i)}}));
const gate=(n,mode='strict')=>({mode,windows:[[1000,1000+n]]});
export function runNewTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},q=(r,g=gate(60),ordered=true)=>analyzePower(r,g,ordered),reject=f=>{try{f();return false}catch{return true}};
 check('61 relevés donnent 60 secondes et 150 W',()=>{let x=q(rows(61));return x.seconds===60&&x.best[60]===150&&x.best[300]===null});
 check('60 relevés insuffisants pour une minute',()=>q(rows(60)).best[60]===null);
 check('Zéro réel conservé dans la moyenne',()=>q(rows(61,i=>i===0?0:150)).best[60]===148.75);
 check('Puissance absente interrompt la fenêtre',()=>q(rows(61,i=>i===30?null:150)).best[60]===null);
 check('Lacune temporelle non interpolée',()=>q(rows(61).filter((_,i)=>i!==30)).best[60]===null);
 check('Horodatage répété exclu',()=>{let r=rows(61);r.splice(30,0,r[30]);return q(r).best[60]===null});
 check('Pause entre fenêtres non comblée',()=>q(rows(61),{mode:'strict',windows:[[1000,1030],[1030,1060]]}).best[60]===null);
 check('Puissance au-delà du plafond signalée et exclue',()=>{let x=q(rows(61,i=>i===30?2001:150));return x.aboveLimitIntervals===2&&x.best[60]===null});
 check('Chronologie non ordonnée refusée',()=>{let r=rows(61);[r[29],r[30]]=[r[30],r[29]];return q(r).seconds===0&&q(rows(61),gate(60),false).seconds===0});
 check('Meilleure moyenne glissante sur une heure',()=>{let x=q(rows(3661,i=>i<60?100:200),gate(3660));return x.best[3600]===200&&x.longestRun===3660});
 check('Aucune concaténation de séances ni puissance route',()=>{let h=createPower();observePower(h,rows(31),'indoor','a',gate(30),true);observePower(h,rows(31),'indoor','b',gate(30),true);observePower(h,rows(61),'road','c',gate(60),true);return h.modes.strict.files===2&&h.modes.strict.byDuration[60].best===null&&reject(()=>observePower(h,rows(31),'indoor','a',gate(30),true))});
 check('Modes séparés et diagnostic sans valeurs de watts',()=>{let h=createPower();observePower(h,rows(61),'indoor','a',gate(60),true);observePower(h,rows(61,()=>180),'indoor','b',gate(60,'conditional-candidate'),true);let t=Object.fromEntries(Object.entries(h.modes).map(([m,v])=>[m,{files:v.files,seconds:{power:v.seconds,positivePower:v.positiveSeconds}}]));let r=finishPower(h,t),safe=publicReport({powerSport:r.sport,powerHistory:r.summary});return r.sport.strict[60]===150&&r.sport['conditional-candidate'][60]===180&&!('powerSport'in safe)&&!safe.powerHistory.ftpEstimated});
 check('Annulation et chronomètre déclaré sans fenêtre',()=>reject(()=>analyzePower(rows(61),gate(60),true,{active:()=>false}))&&q(rows(61),{mode:'declared-only',windows:[]}).seconds===0);
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
