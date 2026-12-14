import {validateProfile,zone,analyzeHeart,createLoad,observeLoad,finishLoad,publicReport} from './load.mjs';
import {runTests as prior} from '../banc-r8l-puissance/tests.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {qualify,empty,aggregate} from '../banc-r8h-durees/timing.mjs';
const p={rest:50,threshold:150,max:170},start=1165399200,gate={mode:'strict',windows:[[start,start+60]]};
const fixture=(offset=0,edit=x=>x)=>[{global:18,fields:{2:start+offset,7:60000,8:60000}},...Array.from({length:61},(_,i)=>({global:20,fields:edit({253:start+offset+i,3:122,4:90,5:i*600,2:3000+i,6:6000})}))];
export function runNewTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=f=>{try{f();return false}catch{return true}};
 const q=(m=fixture(),g=gate,o=true)=>analyzeHeart(m,g,o,p).result;
 check('Profil cohérent exigé, aucun défaut implicite',()=>validateProfile(p).rest===50&&reject(()=>validateProfile(null))&&reject(()=>validateProfile({...p,max:140})));
 check('Bornes de réserve exactes et valeurs au-dessus du max séparées',()=>zone(49,49,p)==='belowRest'&&zone(109,109,p)==='under50'&&zone(110,110,p)==='50to60'&&zone(122,122,p)==='60to70'&&zone(170,170,p)==='90to100'&&zone(171,171,p)==='aboveMax');
 check('Moyenne des deux bornes et mesure manquante',()=>zone(121,123,p)==='60to70'&&zone(null,123,p)===null);
 check('60 secondes réelles, conservation des zones',()=>{let r=q();return r.heartSeconds===60&&r.zoneSeconds['60to70']===60&&r.atOrAboveThresholdSeconds===0});
 check('FC au seuil actuel et au-dessus du max recensée',()=>{let r=q(fixture(0,x=>({...x,3:171})));return r.atOrAboveThresholdSeconds===60&&r.zoneSeconds.aboveMax===60});
 check('Trou et doublon exclus sans interpolation',()=>{let a=fixture();a.splice(20,1);let b=fixture();b.splice(20,0,b[20]);return q(a).heartSeconds===58&&q(b).heartSeconds===58});
 check('FC manquante sans suppression de durée observée',()=>{let a=fixture();a[20].fields[3]=null;let r=q(a);return r.observedSeconds===60&&r.heartSeconds===58});
 check('Pause et chronologie non qualifiée',()=>q(fixture(),{mode:'strict',windows:[[start,start+20],[start+40,start+60]]}).heartSeconds===40&&q(fixture(),gate,false).heartSeconds===0&&q(fixture(),{mode:'declared-only',windows:[]}).heartSeconds===0);
 check('Fenêtres hors durée refusées et annulation',()=>reject(()=>q(fixture(),{mode:'strict',windows:[[start,start+61]]}))&&reject(()=>analyzeHeart(fixture(),gate,true,p,{active:()=>false})));
 check('Historique sans mélange des modes et types, fenêtres inclusives',()=>{let h=createLoad(),t=empty();h.profile=p;for(const [i,d,k,m] of [[1,0,'road','strict'],[2,35,'road','strict'],[3,36,'indoor','provisional-interior'],[4,42,'indoor','conditional-candidate']]){let off=d*86400,a=fixture(off),g={mode:m,windows:[[start+off,start+off+60]]};observeLoad(h,a,k,''+i,g,true);aggregate(t[k],qualify(a,k,{gate:g}));}let r=finishLoad(h,t).summary;return r.activities===4&&r.windows[7].road.strict.files===0&&r.windows[7].indoor['provisional-interior'].files===1&&r.windows[42].road.strict.files===1&&r.totals.road.strict.files===2;});
 check('Doublon et divergence avec chronomètre refusés',()=>{let h=createLoad();h.profile=p;observeLoad(h,fixture(),'road','x',gate,true);return reject(()=>observeLoad(h,fixture(),'road','x',gate,true))&&reject(()=>finishLoad(h,empty()));});
 check('Diagnostic sans profil numérique ni date individuelle',()=>{let h=createLoad(),t=empty();h.profile=p;let a=fixture();observeLoad(h,a,'road','x',gate,true);aggregate(t.road,qualify(a,'road',{gate}));const r=finishLoad(h,t),safe=publicReport({loadHistory:r.summary,loadSport:r.sport,powerSport:{}});return !('loadSport'in safe)&&!('powerSport'in safe)&&!safe.loadHistory.recoveryEstimated;});
 return checks;
}
export function runBinaryTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}};check('FIT binaire : concordance des durées avec R8H',()=>{let a=readFIT(qualifiedFixture({start,elapsed:100,hr:130})),h=createLoad(),t=empty();h.profile=p;let g={mode:'strict',windows:[[start,start+100]]};observeLoad(h,a,'road','x',g,true);aggregate(t.road,qualify(a,'road',{gate:g}));return finishLoad(h,t).summary.totals.road.strict.heartSeconds===100;});return checks;}
export async function runTests(){const checks=[...(await prior()).checks,...runNewTests(),...runBinaryTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
