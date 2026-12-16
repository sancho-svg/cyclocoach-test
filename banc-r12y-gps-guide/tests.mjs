import {createObserver} from './observer.mjs';
import {rejectReason,makeReasons} from './reasons.mjs';
import {runTests as orientationTests} from '../banc-r12v-orientation/tests.mjs';
import {runCourseTests} from '../banc-r12w-cap/tests.mjs';
export function runObserverTests(){
 const checks=[],test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name:'R12Y : '+name,ok})};
 function fixture(){let time=1000,shown=true,good,bad,clears=[],starts=0;const geo={watchPosition:(a,b)=>{starts++;good=a;bad=b;return 0},clearWatch:i=>clears.push(i)},m=createObserver({geo,now:()=>time,visible:()=>shown});return {m,push:(h,extra={})=>{time+=1000;good({timestamp:time,coords:{latitude:49,longitude:0.2,heading:h,speed:5,accuracy:5,...extra}})},err:code=>bad({code}),hide:()=>{shown=false},advance:ms=>{time+=ms},clears,starts:()=>starts}}
 test('aucun GPS avant action',()=>{const f=fixture();return f.starts()===0&&!f.m.snapshot().active});
 test('une seule acquisition simultanée',()=>{const f=fixture();return f.m.start()&&!f.m.start()&&f.starts()===1});
 test('cap réel et demi-tour',()=>{const f=fixture();f.m.start();f.push(0);f.push(90);f.push(270);const r=f.m.snapshot();return r.usable===3&&r.changes45===2&&r.reversals135===1&&r.presentation.cap===270&&r.presentation.arrowAngle===0});
 test('arrêt et cap absent',()=>{const f=fixture();f.m.start();f.push(null);f.push(90);f.push(180,{speed:0});const r=f.m.snapshot();return r.held===2&&r.usable===1&&r.presentation.cap===90&&!r.presentation.current});
 test('péremption sans nouveau callback',()=>{const f=fixture();f.m.start();f.push(90);f.advance(6000);return !f.m.tick().presentation.current&&f.m.snapshot().status==='stale'});
 test('sortie et callbacks tardifs neutralisés',()=>{const f=fixture();f.m.start();f.push(90);f.m.stop();f.push(270);return f.clears.length===1&&f.clears[0]===0&&f.m.snapshot().received===1&&!f.m.snapshot().active});
 test('page masquée arrête la mesure',()=>{const f=fixture();f.m.start();f.hide();f.m.tick();return f.clears.length===1&&f.m.snapshot().status==='hidden'});
 test('permission refusée',()=>{const f=fixture();f.m.start();f.err(1);return f.m.snapshot().status==='denied'&&!f.m.snapshot().active});
 test('signal perdu puis reprise',()=>{const f=fixture();f.m.start();f.push(90);f.err(2);if(f.m.snapshot().presentation.current)return false;f.push(270);return f.m.snapshot().presentation.current&&f.m.snapshot().presentation.cap===270});
 test('aucune coordonnée dans le diagnostic',()=>{const f=fixture();f.m.start();f.push(90);const s=JSON.stringify(f.m.snapshot());return !s.includes('latitude')&&!s.includes('longitude')&&!s.includes('timestamp')});
 test('redémarrage sans cap ancien',()=>{const f=fixture();f.m.start();f.push(90);f.m.stop();f.m.start();return f.m.snapshot().presentation.cap===null&&f.m.snapshot().received===0});
 test('absence de GPS ou page non visible',()=>!createObserver({geo:null}).start()&&!createObserver({geo:{watchPosition(){},clearWatch(){}},visible:()=>false}).start());
 test('immobilité distinguée du cap manquant',()=>{const f=fixture();f.m.start();f.push(90,{speed:0});f.push(null);const r=f.m.snapshot();return r.rejections['speed-low']===1&&r.rejections['heading-missing']===1&&r.held===2});
 test('précision et vitesse absente distinguées',()=>{const f=fixture();f.m.start();f.push(90,{accuracy:40});f.push(90,{speed:null});const r=f.m.snapshot();return r.rejections.accuracy===1&&r.rejections['speed-missing']===1});
 test('cap invalide et vitesse incohérente',()=>{const f=fixture();f.m.start();f.push(361);f.push(90,{speed:90});return f.m.snapshot().rejections['heading-invalid']===1&&f.m.snapshot().rejections['speed-high']===1});
 test('dates périmées, futures et répétées',()=>{const p={timestamp:1000,coords:{latitude:49,longitude:.2,heading:90,speed:5,accuracy:5}};return rejectReason(p,6000)==='stale'&&rejectReason(p,-1000)==='future'&&rejectReason(p,1000,1000)==='out-of-order'});
 test('total des motifs égal aux mesures écartées',()=>{const f=fixture();f.m.start();f.push(null);f.push(90);f.push(0,{speed:0});const r=f.m.snapshot();return Object.values(r.rejections).reduce((a,b)=>a+b,0)===r.held&&r.usable+r.held===r.received});
 test('compteurs de rejet indépendants et remis à zéro',()=>{const f=fixture();f.m.start();f.push(null);const r=f.m.snapshot();r.rejections['heading-missing']=999;if(f.m.snapshot().rejections['heading-missing']!==1)return false;f.m.stop();f.m.start();return f.m.snapshot().rejections['heading-missing']===0});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export async function runAll(){const a=await orientationTests(),b=runCourseTests(),c=runObserverTests(),checks=[...a.checks,...b.checks,...c.checks];return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length}}
