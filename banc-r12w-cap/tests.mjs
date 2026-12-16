import {createCoursePresentation} from './course.mjs';
export function runCourseTests(){
 const checks=[],test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name,ok})};
 const p=(heading,t=1000,extra={})=>({timestamp:t,coords:{latitude:49,longitude:0.2,heading,speed:5,accuracy:5,...extra}});
 test('cap réel indépendant du parcours prévu',()=>{const m=createCoursePresentation(),r=m.update({...p(90),plannedHeading:0,onRoute:false},1000);return r.cap===90&&r.angle===-90&&r.arrowAngle===0&&r.current});
 test('demi-tour hors tracé',()=>{const m=createCoursePresentation();m.update(p(90),1000);const r=m.update({...p(270,2000),plannedHeading:90,onRoute:false},2000);return r.cap===270&&r.arrowAngle===0});
 test('rotation physique ignorée',()=>{const m=createCoursePresentation();m.update(p(90),1000);return m.update({...p(90,2000),deviceOrientation:180},2000).cap===90});
 test('cap absent au départ sans flèche fictive',()=>createCoursePresentation().update(p(null),1000).arrowAngle===null);
 test('arrêt conserve cap sans le présenter actuel',()=>{const m=createCoursePresentation();m.update(p(90),1000);const r=m.update(p(180,2000,{speed:0}),2000);return r.cap===90&&!r.current});
 test('GPS périmé et signal absent',()=>{const m=createCoursePresentation();m.update(p(90),1000);return !m.tick(6000).current&&m.update(null,7000).cap===90});
 test('GPS imprécis ou vitesse incohérente refusé',()=>{const m=createCoursePresentation();m.update(p(90),1000);return m.update(p(270,2000,{accuracy:40}),2000).cap===90&&m.update(p(270,3000,{speed:80}),3000).cap===90});
 test('cap valide reprend après perte',()=>{const m=createCoursePresentation();m.update(p(90),1000);m.tick(7000);return m.update(p(270,8000),8000).current&&m.tick(8000).cap===270});
 test('mesure ancienne et future refusées',()=>{const m=createCoursePresentation();m.update(p(90,2000),2000);return m.update(p(0,1000),2100).cap===90&&m.update(p(180,9000),3000).cap===90});
 test('passage nord sans rotation de 360 degrés',()=>{const m=createCoursePresentation(),a=m.update(p(359),1000),b=m.update(p(0,2000),2000);return b.angle-a.angle===-1&&b.arrowAngle===0});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
