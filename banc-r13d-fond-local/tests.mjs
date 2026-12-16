import {runAll as previous} from '../banc-r13c-zoom/tests.mjs';
import {createLocalNavigation} from './local-navigation.mjs';
import {prepareRoadLayer,readAvailableMap} from './road-layer.mjs';
import {paintWithRoads} from './overlay.mjs';
export async function runAll(){
 const checks=[...previous().checks],test=async(name,fn)=>{let ok=false;try{ok=(await fn())===true}catch{}checks.push({name,ok})};
 const node=(id,lat,lon)=>({type:'node',id,lat,lon}),data=[node(1,49,.2),node(2,49.0009,.2),node(3,49.0009,.201),{type:'way',id:10,nodes:[1,2],tags:{highway:'residential'}},{type:'way',id:11,nodes:[2,3],tags:{highway:'service',access:'private'}}],item={type:'trace',segments:[[{lat:49,lon:.2},{lat:49.0009,lon:.2}]]},v={width:300,height:500,pixelsPerMetre:.7};
 const fix=(h,t=1000)=>({timestamp:t,coords:{latitude:49,longitude:.2,heading:h,speed:5,accuracy:4}});
 const frame=(h,e=data)=>{const m=createLocalNavigation(item,e);m.update(fix(h),1000);return m.frame(v)};
 await test('fond et GPX partagent le même cap',()=>{const r=frame(0);return JSON.stringify(r.roadLines[0])===JSON.stringify(r.lines[0])&&r.roadLines[0][1].y<r.arrow.y});
 await test('demi-tour fait pivoter simultanément routes et trace',()=>{const r=frame(180);return r.lines[0][1].y>r.arrow.y&&JSON.stringify(r.roadLines[0])===JSON.stringify(r.lines[0])&&r.arrow.rotation===0});
 await test('route privée représentée sans devenir itinéraire',()=>{const m=createLocalNavigation(item,data);return m.summary().roadEdges===2&&m.summary().traceEdges===1&&!m.summary().routeGuidanceActive});
 await test('pas de carte : trace locale conservée',()=>{const r=frame(0,null);return r.roadLines.length===0&&r.lines.length===1&&r.roadStatus==='none'});
 await test('carte sans nœud refusée',()=>{try{createLocalNavigation(item,data.filter(x=>x.id!==2));return false}catch{return true}});
 await test('zoom agit à l’identique sur routes et GPX',()=>{const m=createLocalNavigation(item,data);m.update(fix(90),1000);const a=m.frame(v),b=m.frame({...v,pixelsPerMetre:1.4});return JSON.stringify(b.lines[0])===JSON.stringify(b.roadLines[0])&&a.arrow.x===b.arrow.x&&Math.abs(b.lines[0][1].x-b.arrow.x)>Math.abs(a.lines[0][1].x-a.arrow.x)});
 await test('données sources intactes',()=>{const before=JSON.stringify(data);frame(270);return before===JSON.stringify(data)});
 await test('carte lointaine non affichée, aucune couverture supposée',()=>{const layer=prepareRoadLayer(data,p=>({x:(p.lon-.2)*70000,y:(p.lat-49)*111000}));return layer.query({x:9000,y:9000},100).length===0});
 await test('cache élargi préféré puis cache asphalte si indisponible',async()=>{const r=await readAvailableMap(null,{expanded:'expanded-key',asphalt:'asphalt-key'},async(_,key)=>({status:key==='expanded-key'?'expired':'ready',elements:data}));return r.kind==='asphalt-only'&&r.attempts.length===2});
 await test('aucun réseau distant si caches absents',async()=>{let calls=0;const r=await readAvailableMap(null,{expanded:'expanded-key',asphalt:'asphalt-key'},async()=>{calls++;return {status:'empty'}});return calls===2&&r.kind==='none'&&r.elements===null});
 await test('fond effacé dès perte de position',()=>{const a={},b={},c={},el=o=>({setAttribute:(k,v)=>o[k]=v,removeAttribute:k=>delete o[k]}),svg={querySelector:s=>el(s==='#trace'?a:s==='#arrow'?b:c)};paintWithRoads(svg,frame(0));if(!c.d)return false;paintWithRoads(svg,{status:'no-position',lines:[],arrow:null});return c.d===''&&b.visibility==='hidden'});
 await test('rapport sans géométrie ni coordonnées',()=>{const m=createLocalNavigation(item,data);m.update(fix(0),1000);const s=m.summary();return !s.coordinatesExported&&!('roadLines' in s)&&!('position' in s)});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
