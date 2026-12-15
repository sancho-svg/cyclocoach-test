import {prepareTrace,createMatcher} from '../banc-r12a-gps/matching.mjs';
import {createQualityMatcher} from './quality.mjs';
import {createAcquisition} from './acquisition.mjs';
const T=1700000000000,D=180/Math.PI/6371000,pt=(x,y=0)=>({lat:49+y*D,lon:.2+x*D/Math.cos(49*Math.PI/180),ele:null}),item=()=>({type:'trace',segments:[[pt(0),pt(100),pt(200),pt(300)]]}),fix=(x=10,t=T,accuracy=4)=>({...pt(x),t,accuracy}),make=()=>createQualityMatcher(prepareTrace(item()));
export function runQualityTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const reason=(f,wall=T)=>{const a=make(),r=a.observe(f,wall);return [r.rejectionCode,a.summary().quality]};
 for(const [name,f,wall,code] of [
 ['coordonnées invalides',{...fix(),lat:91},T,'coordinate-invalid'],
 ['horloge invalide',fix(),NaN,'clock-invalid'],
 ['horodatage invalide',{...fix(),t:NaN},T,'timestamp-invalid'],
 ['position future',fix(10,T+1),T,'future-fix'],
 ['position périmée',fix(10,T-4001),T,'stale-fix'],
 ['précision absente',{...fix(),accuracy:null},T,'accuracy-invalid'],
 ['précision nulle',fix(10,T,0),T,'accuracy-invalid'],
 ['précision insuffisante',fix(10,T,16),T,'accuracy-insufficient']
 ])check('R12E : '+name,()=>{let [r,q]=reason(f,wall);return r===code&&q.rejectedByReason[code]===1&&q.countsConsistent});
 check('R12E : premier motif selon ordre du filtre',()=>reason({...fix(10,T-5000,50),lat:91})[0]==='coordinate-invalid');
 check('R12E : horodatage répété même après perte',()=>{let a=make();a.observe(fix(),T);a.gap();return a.observe(fix(),T).rejectionCode==='timestamp-non-increasing'&&a.summary().quality.countsConsistent});
 check('R12E : saut GPS isolé et horodatage consommé',()=>{let a=make();a.observe(fix(),T);let b=a.observe(fix(200,T+1000),T+1000),c=a.observe(fix(10,T+1000),T+1000);return b.rejectionCode==='gps-jump'&&c.rejectionCode==='timestamp-non-increasing'&&a.summary().quality.countsConsistent});
 check('R12E : hors trace accepté comme position, jamais rapprochement',()=>{let a=make();a.observe({...pt(10,80),t:T,accuracy:4},T);let s=a.summary();return s.accepted===1&&s.confirmed===0&&s.quality.acceptedByStatus['off-trace']===1&&s.quality.countsConsistent});
 check('R12E : acquisition et rapprochement comptés distinctement',()=>{let a=make();for(let i=0;i<5;i++)a.observe(fix(10+i*5,T+i*1000),T+i*1000);let q=a.summary().quality;return q.acceptedByStatus.acquiring===2&&q.acceptedByStatus['matched-shadow']===3&&q.countsConsistent});
 check('R12E : mêmes états que R12A sur une séquence mixte',()=>{let model=prepareTrace(item()),a=createMatcher(model),b=createQualityMatcher(model);const rows=[fix(),fix(15,T+1000),fix(20,T+2000),fix(22,T+3000,30),fix(24,T+4000),fix(25,T+5000),fix(26,T+6000),{...pt(26,80),t:T+7000,accuracy:4},fix(26,T+8000)];for(const f of rows){let x=a.observe(f,f.t),y=b.observe(f,f.t);delete y.rejectionCode;if(JSON.stringify(x)!==JSON.stringify(y))return false}let x=b.summary(),{quality,...base}=x;return JSON.stringify(base)===JSON.stringify(a.summary())&&quality.countsConsistent});
 check('R12E : résumé indépendant et aucune valeur privée',()=>{let a=make();a.observe(fix(),T);let s=a.summary();s.quality.acceptedByStatus.acquiring=99;let q=a.summary();return q.quality.acceptedByStatus.acquiring===1&&!JSON.stringify(q).includes('latitude')&&!JSON.stringify(q).includes('approximateAlongM')&&!q.quality.rawMeasurementsExported&&!q.quality.gpsAccuracyValidated});
 check('R12E : acquisition native instrumentée, rejets et acceptation réconciliés',()=>{let now=T,mono=0,cb,clears=0;let a=createAcquisition(item(),{geo:{watchPosition(s){cb=s;return 0},clearWatch(){clears++}},wall:()=>now,mono:()=>mono});a.start(true);for(const [x,acc,age] of [[10,30,0],[10,4,0],[15,4,0],[20,4,0],[20,4,5000]]){const p=pt(x);cb({timestamp:now-age,coords:{latitude:p.lat,longitude:p.lon,accuracy:acc}});now+=1000;mono+=1000}a.stop();let s=a.summary();return clears===1&&s.callbacks===5&&s.matching.accepted===3&&s.matching.rejected===2&&s.matching.quality.rejectedByReason['accuracy-insufficient']===1&&s.matching.quality.rejectedByReason['stale-fix']===1&&s.matching.quality.countsConsistent&&!s.gpsAccuracyValidated});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
