import {analyzeDrift,createDrift,observeDrift,finishDrift,publicReport} from './drift.mjs';
import {runTests as prior} from '../banc-r8n-indice/tests.mjs';
const start=1165399200,rows=(n=1801,edit=x=>x)=>Array.from({length:n},(_,i)=>({global:20,fields:edit({253:start+i,3:120,4:90,7:150},i)})),gate=(n=1800,mode='strict')=>({mode,windows:[[start,start+n]]});
export function runNewTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},q=(r=rows(),g=gate(),o=true)=>analyzeDrift(r,g,o),reject=f=>{try{f();return false}catch{return true}};
 check('10 min de préparation et deux fois 10 min, constantes',()=>{let x=q();return x.validSeconds===1800&&x.candidates===1&&x.comparable===1&&x.values[0].driftPercent===0;});
 check('Préparation et durée intégrales exigées',()=>q(rows(1800)).candidates===0&&q(rows(1201),gate(1200)).candidates===0);
 check('Dérive positive à puissance constante',()=>{let x=q(rows(1801,(r,i)=>({...r,3:i>1200?132:120}))).values[0];return x.driftPercent>9.9&&x.driftPercent<=10&&x.hrDelta>11.9;});
 check('Écart de puissance des moitiés exclu',()=>q(rows(1801,(r,i)=>({...r,7:i>1200?170:150}))).powerRejected===1);
 check('Variabilité par minute exclue même si moitiés proches',()=>q(rows(1801,(r,i)=>({...r,7:i>=660&&i<720?200:150}))).powerRejected===1);
 check('Cadence différente exclue',()=>q(rows(1801,(r,i)=>({...r,4:i>1200?100:90}))).cadenceRejected===1);
 check('Donnée manquante ou zéro impose une nouvelle préparation',()=>q(rows(1801,(r,i)=>({...r,7:i===900?0:150}))).candidates===0&&q(rows(1801,(r,i)=>({...r,3:i===900?null:120}))).candidates===0);
 check('Pause, trou et doublon interrompent la continuité',()=>{let a=rows();a.splice(900,1);let b=rows();b.splice(900,0,b[900]);return q(a).candidates===0&&q(b).candidates===0&&q(rows(),{mode:'strict',windows:[[start,start+900],[start+900,start+1800]]}).candidates===0;});
 check('Fenêtres non superposées après préparation',()=>q(rows(3001),gate(3000)).comparable===2);
 check('Aucune observation route ni concaténation',()=>{let h=createDrift();observeDrift(h,rows(901),'indoor','a',gate(900),true);observeDrift(h,rows(901),'indoor','b',gate(900),true);observeDrift(h,rows(),'road','c',gate(),true);return h.modes.strict.files===2&&h.modes.strict.candidates===0&&reject(()=>observeDrift(h,rows(),'indoor','a',gate(),true));});
 check('Modes séparés et médiane seulement à trois séances',()=>{let h=createDrift();for(let i=0;i<3;i++)observeDrift(h,rows(),'indoor','a'+i,gate(),true);observeDrift(h,rows(),'indoor','b',gate(1800,'conditional-candidate'),true);let t=Object.fromEntries(Object.entries(h.modes).map(([m,v])=>[m,{files:v.files,seconds:{heart:v.validSeconds,positivePower:v.validSeconds,positiveCadence:v.validSeconds}}]));const r=finishDrift(h,t);return r.sport.strict.driftPercent===0&&r.sport['conditional-candidate'].driftPercent===null&&!('driftSport'in publicReport({driftSport:r.sport,driftHistory:r.summary}));});
 check('Annulation et chronologie non qualifiée',()=>reject(()=>analyzeDrift(rows(),gate(),true,{active:()=>false}))&&q(rows(),gate(),false).candidates===0&&q(rows(),{mode:'declared-only',windows:[]}).candidates===0);
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
