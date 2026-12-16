import {createCourseFallback} from './fallback.mjs';
export function runTests(){
 const checks=[],test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name,ok})};
 const p=(x,y,t,extra={})=>({timestamp:t,coords:{latitude:49+y/111194.9266,longitude:.2+x/(111194.9266*Math.cos(49*Math.PI/180)),accuracy:2,speed:null,heading:null,...extra}});
 const feed=(m,points)=>points.reduce((_,f)=>m.update(f,f.timestamp),null);
 const line=(h=0,extra={})=>Array.from({length:7},(_,i)=>p(i*6*Math.sin(h*Math.PI/180),i*6*Math.cos(h*Math.PI/180),1000+i*1000,extra));
 const near=(a,b)=>Math.abs(((a-b+540)%360)-180)<1;
 test('cap natif prioritaire',()=>{const m=createCourseFallback(),r=feed(m,line(0,{speed:6,heading:90}));return r.source==='native'&&r.cap===90});
 test('cap de secours nord',()=>{const m=createCourseFallback(),r=feed(m,line());return r.current&&r.source==='estimated'&&near(r.cap,0)});
 test('cap de secours est',()=>{const r=feed(createCourseFallback(),line(90));return r.current&&near(r.cap,90)&&r.arrowAngle===0});
 test('cap de secours sud',()=>{const r=feed(createCourseFallback(),line(180));return r.current&&near(r.cap,180)});
 test('cap de secours ouest',()=>{const r=feed(createCourseFallback(),line(270));return r.current&&near(r.cap,270)});
 test('immobilité sans cap inventé',()=>{const r=feed(createCourseFallback(),Array.from({length:7},(_,i)=>p(0,0,1000+i*1000)));return !r.current&&r.cap===null});
 test('vitesse native faible jamais contournée',()=>!feed(createCourseFallback(),line(0,{speed:.5})).current);
 test('précision insuffisante refusée',()=>!feed(createCourseFallback(),line(0,{accuracy:25})).current);
 test('incertitude trop grande même avec fixes admissibles',()=>!feed(createCourseFallback(),line(0,{accuracy:20})).current);
 test('position ancienne rejetée',()=>{const m=createCourseFallback();return !m.update(p(0,0,1000,{speed:6,heading:90}),6000).current});
 test('saut de position rejeté',()=>{const m=createCourseFallback();feed(m,line());const r=m.update(p(1000,0,8000,{speed:6,heading:90}),8000);return !r.current&&m.summary().jumps===1});
 test('perte de signal ne conserve pas un cap actuel',()=>{const m=createCourseFallback();feed(m,line());return !m.tick(11000).current});
 test('interruption temporelle impose nouvelle confirmation',()=>{const m=createCourseFallback();feed(m,line());return !m.update(p(0,60,13000),13000).current});
 test('demi-tour natif immédiat',()=>{const m=createCourseFallback();feed(m,line());const r=m.update(p(0,30,8000,{heading:180,speed:6}),8000);return r.source==='native'&&r.cap===180});
 test('demi-tour estimé reconfirmé',()=>{const m=createCourseFallback();feed(m,line());const r=feed(m,Array.from({length:8},(_,i)=>p(0,30-i*6,8000+i*1000)));return r.source==='estimated'&&near(r.cap,180)});
 test('absence de données personnelles exportées',()=>{const m=createCourseFallback();feed(m,line());const s=m.summary();return s.estimated>0&&!('latitude' in s)&&!s.coordinatesExported&&!s.terrainValidated});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
