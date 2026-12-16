import {createLocalNavigation} from './local-navigation.mjs';
export function runTests(){
 const checks=[],test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name,ok})};
 const p=(x,y)=>({lat:49+y/111194.9266,lon:.2+x/(111194.9266*Math.cos(49*Math.PI/180))}),item={type:'trace',segments:[[p(0,0),p(0,100),p(100,100)]]},view={width:300,height:500,pixelsPerMetre:.7};
 const fix=(x,y,t,extra={})=>{const a=p(x,y);return {timestamp:t,coords:{latitude:a.lat,longitude:a.lon,heading:null,speed:null,accuracy:2,...extra}}};
 const fresh=()=>createLocalNavigation(item),feed=(m,start=1000)=>{for(let i=0;i<7;i++){const f=fix(0,i*6,start+i*1000);m.update(f,f.timestamp)}return m.frame(view)};
 test('cap estimé en haut sans cap natif',()=>{const m=fresh(),r=feed(m);return r.status==='current'&&r.courseSource==='estimated'&&r.arrow.rotation===0&&r.lines[0][1].y<r.arrow.y});
 test('source du cap identifiable et comptabilisée',()=>{const m=fresh();feed(m);const s=m.summary();return s.courseEstimated>0&&s.courseNative===0&&s.courseAccepted===s.courseEstimated});
 test('cap natif reprend immédiatement la priorité',()=>{const m=fresh();feed(m);m.update(fix(0,30,8000,{speed:6,heading:180}),8000);const r=m.frame(view);return r.courseSource==='native'&&r.lines[0][1].y>r.arrow.y&&m.summary().courseNative===1});
 test('zoom conserve ancrage et provenance',()=>{const m=fresh(),r=feed(m),z=m.frame({...view,pixelsPerMetre:1.4});return z.courseSource===r.courseSource&&z.arrow.x===r.arrow.x&&z.arrow.y===r.arrow.y&&z.lines[0][1].y<r.lines[0][1].y});
 test('absence de cap à vitesse trop basse',()=>{const m=fresh();for(let i=0;i<7;i++)m.update(fix(0,i*6,1000+i*1000,{speed:.5}),1000+i*1000);return m.frame(view).status==='no-course'});
 test('perte GPS puis nouvelle confirmation nécessaire',()=>{const m=fresh();feed(m);m.tick(11000);if(m.frame(view).arrow!==null)return false;m.update(fix(0,60,12000),12000);return m.frame(view).status==='held'&&!m.frame(view).arrow.current});
 test('saut écarté et aucune estimation actuelle',()=>{const m=fresh();feed(m);m.update(fix(1000,1000,8000),8000);return m.frame(view).arrow===null&&m.summary().positionRejected===1});
 test('diagnostic agrégé sans positions',()=>{const m=fresh();feed(m);const s=m.summary();return !s.coordinatesExported&&!('position' in s)&&!s.courseDiagnostic.coordinatesExported&&!s.routeGuidanceActive});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
