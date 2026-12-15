import {analyzeHeart,createLoad,observeLoad,finishIndex,score,publicReport} from './load.mjs';
import {runTests as prior} from '../banc-r8m-charge/tests.mjs';
import {empty,aggregate,qualify} from '../banc-r8h-durees/timing.mjs';
const p={rest:50,threshold:150,max:170},start=1165399200,gate={mode:'strict',windows:[[start,start+60]]};
const fixture=(hr=110,offset=0)=>[{global:18,fields:{2:start+offset,7:60000,8:60000}},...Array.from({length:61},(_,i)=>({global:20,fields:{253:start+offset+i,3:typeof hr==='function'?hr(i):hr,4:90,5:i*600,2:3000+i,6:6000}}))];
export function runNewTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},q=(hr,g=gate)=>score(analyzeHeart(fixture(hr),g,true,p).result,p),reject=f=>{try{f();return false}catch{return true}};
 check('Une minute à 50 % de réserve = 0,5 minute équivalente',()=>q(110).equivalentMinutes===.5&&q(110).meanReservePercent===50);
 check('Repos réel distingué de donnée absente',()=>q(50).equivalentMinutes===0&&q(null).equivalentMinutes===null);
 check('100 % de réserve = durée entière',()=>q(170).equivalentMinutes===1);
 check('Hors référence exclu sans écrêtage',()=>q(171).equivalentMinutes===null&&q(171).excludedOutsideReferenceSeconds===60&&q(49).qualifiedSeconds===0);
 check('Données manquantes non extrapolées',()=>{let x=q(i=>i===30?null:110);return x.qualifiedSeconds===58&&Math.abs(x.equivalentMinutes-58/120)<1e-10&&Math.abs(x.coveragePercent-5800/60)<1e-10});
 check('Pause non imputée',()=>q(110,{mode:'strict',windows:[[start,start+30]]}).equivalentMinutes===.25);
 check('Chronomètre déclaré : résultat absent',()=>q(110,{mode:'declared-only',windows:[]}).equivalentMinutes===null);
 check('Numérateur incohérent refusé',()=>{let a=analyzeHeart(fixture(),gate,true,p).result;return reject(()=>score({...a,reserveNumerator:999999},p));});
 check('Agrégation exacte et fenêtres historiques, modes séparés',()=>{let h=createLoad(),t=empty();h.profile=p;for(const [id,d,hr,k,m] of [['a',0,110,'road','strict'],['b',40,170,'indoor','provisional-interior'],['c',41,110,'indoor','conditional-candidate']]){let off=d*86400,a=fixture(hr,off),g={mode:m,windows:[[start+off,start+off+60]]};observeLoad(h,a,k,id,g,true);aggregate(t[k],qualify(a,k,{gate:g}));}const r=finishIndex(h,t);return r.indexSport.all.road.strict.equivalentMinutes===.5&&r.indexSport[7].road.strict.equivalentMinutes===null&&r.indexSport[42].road.strict.equivalentMinutes===.5&&r.indexSport[7].indoor['provisional-interior'].equivalentMinutes===1&&r.indexSport[7].indoor['conditional-candidate'].equivalentMinutes===.5;});
 check('Diagnostic sans indice ni profil numérique',()=>{let h=createLoad(),t=empty();h.profile=p;let a=fixture();observeLoad(h,a,'road','x',gate,true);aggregate(t.road,qualify(a,'road',{gate}));const r=finishIndex(h,t),safe=publicReport({loadHistory:r.summary,loadSport:r.sport,indexHistory:r.index,indexSport:r.indexSport}),s=JSON.stringify(safe);return !s.includes('reserveNumerator')&&!s.includes('equivalentMinutes')&&!s.includes('meanReservePercent')&&!('loadSport'in safe)&&!safe.indexHistory.recoveryEstimated;});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
