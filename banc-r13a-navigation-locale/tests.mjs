import {createLocalNavigation,prepareView} from './local-navigation.mjs';
export function runTests(){
 const checks=[],test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name,ok})};
 const p=(x,y)=>({lat:49+y/111194.9266,lon:.2+x/(111194.9266*Math.cos(49*Math.PI/180))}),item={type:'trace',segments:[[p(0,0),p(0,100),p(100,100)]]},view={width:300,height:500,pixelsPerMetre:1};
 const fix=(x,y,h,t=1000,extra={})=>{const a=p(x,y);return {timestamp:t,coords:{latitude:a.lat,longitude:a.lon,heading:h,speed:5,accuracy:4,...extra}}};
 const fresh=(it=item)=>createLocalNavigation(it),near=(a,b)=>Math.abs(a-b)<.01;
 test('aucun cap inventé au démarrage',()=>fresh().frame(view).status==='no-position');
 test('position sans cap ne déclenche pas une carte nord en haut fictive',()=>{const m=fresh();m.update(fix(0,0,null),1000);return m.frame(view).status==='no-course'});
 test('cap nord : avant vers haut et flèche fixe',()=>{const m=fresh();m.update(fix(0,0,0),1000);const r=m.frame(view);return near(r.lines[0][1].x,r.arrow.x)&&r.lines[0][1].y<r.arrow.y&&r.arrow.rotation===0});
 test('cap sud : route nord derrière le cycliste',()=>{const m=fresh();m.update(fix(0,0,180),1000);const r=m.frame(view);return r.lines[0][1].y>r.arrow.y&&r.arrow.rotation===0});
 test('cap est hors tracé : la carte suit le GPS et non le tracé',()=>{const m=fresh();m.update(fix(0,200,90),1000);const r=m.frame(view);return r.matchKind==='off-trace'&&r.status==='current'&&r.lines[1][1].y<r.lines[1][0].y&&r.arrow.rotation===0});
 test('cap ouest : ouest vers le haut',()=>{const m=fresh();m.update(fix(100,100,270),1000);const r=m.frame(view);return r.lines[1][0].y<r.arrow.y&&near(r.lines[1][0].x,r.arrow.x)});
 test('arrêt conserve cap en le signalant',()=>{const m=fresh();m.update(fix(0,0,0),1000);m.update(fix(0,0,90,2000,{speed:0}),2000);const r=m.frame(view);return r.status==='held'&&!r.arrow.current&&r.lines[0][1].y<r.arrow.y});
 test('perte de position efface la flèche',()=>{const m=fresh();m.update(fix(0,0,0),1000);m.tick(5000);return m.frame(view).arrow===null});
 test('saut GPS refusé',()=>{const m=fresh();m.update(fix(0,0,0),1000);m.update(fix(1000,0,90,2000),2000);return m.summary().positionRejected===1&&m.frame(view).status==='no-position'});
 test('GPS répété refusé',()=>{const m=fresh();m.update(fix(0,0,0),1000);m.update(fix(0,0,90),1000);return m.summary().positionRejected===1});
 test('lacune jamais transformée en ligne même avec les deux fragments visibles',()=>{const g={type:'trace',segments:[[p(0,0),p(0,50),p(0,1000),p(0,1050)]]},m=fresh(g);m.update(fix(0,0,0),1000);const r=m.frame({...view,pixelsPerMetre:.2});return m.summary().traceGaps===1&&m.summary().traceEdges===2&&r.lines.length===2&&r.lines.every(l=>Math.abs(l[1].y-l[0].y)<11)&&!m.summary().matchingAvailable});
 test('segments séparés jamais reliés',()=>{const g={type:'trace',segments:[[p(0,0),p(0,50)],[p(50,50),p(100,50)]]},m=fresh(g);m.update(fix(0,0,0),1000);return m.frame(view).lines.length===2&&m.summary().traceSegments===2&&!m.summary().matchingAvailable});
 test('original inchangé et export sans coordonnées',()=>{const before=JSON.stringify(item),m=fresh();m.update(fix(0,0,0),1000);m.frame(view);const s=m.summary();return JSON.stringify(item)===before&&!s.coordinatesExported&&!('position' in s)&&!s.routeGuidanceActive});
 test('itinéraire sans géométrie de trace refusé',()=>{try{prepareView({...item,type:'itineraire'});return false}catch{return true}});
 test('vue excessive refusée',()=>{const m=fresh();m.update(fix(0,0,0),1000);return m.frame({...view,pixelsPerMetre:0}).status==='invalid-view'&&m.frame({width:4096,height:4096,pixelsPerMetre:.05}).status==='view-budget'});
 test('position réelle distincte du point projeté sur trace',()=>{const m=fresh();m.update(fix(20,0,0),1000);const r=m.frame(view);return near(r.lines[0][0].x,r.arrow.x-20)});
 test('saut répété ne devient pas valide après un seul rejet',()=>{const m=fresh();m.update(fix(0,0,0),1000);m.update(fix(1000,0,90,2000),2000);m.update(fix(1005,0,90,3000),3000);return m.summary().positionRejected===2&&m.frame(view).arrow===null});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
