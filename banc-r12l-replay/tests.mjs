import {inspectCoverage} from './coverage.mjs';
export function runCoverageTests(){
 const p=(lon,lat=49)=>({lat,lon,ele:null}),t=(...segments)=>({type:'trace',segments}),good=t([p(0),p(.001),p(.002)]),sparse=t([p(0),p(.001),p(.02)]),checks=[];
 const test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name:'R12L : '+name,ok})};
 test('trace fine admissible',()=>inspectCoverage(good).eligible);
 test('espacement excessif non routé',()=>{const r=inspectCoverage(sparse);return r.status==='sparse-edges'&&r.sparseEdges===1&&r.shortEdges===1&&!r.eligible});
 test('plusieurs segments sans raccord fictif',()=>{const r=inspectCoverage(t([p(0),p(.001)],[p(.02),p(.021)]));return r.status==='multiple-segments'&&r.edges===2&&r.sparseEdges===0});
 test('itinéraire non routé distingué',()=>inspectCoverage({...good,type:'itineraire'}).status==='route-only');
 test('doublons sans distance ajoutée',()=>{const r=inspectCoverage(t([p(0),p(0),p(.001)]));return r.eligible&&r.duplicateEdges===1&&r.edges===2});
 test('trace sans déplacement refusée',()=>inspectCoverage(t([p(0),p(0)])).status==='invalid-geometry');
 test('coordonnée invalide refusée',()=>inspectCoverage(t([p(0),p(0,91)])).status==='invalid-geometry');
 test('zone non prise en charge distinguée',()=>inspectCoverage(t([p(0,80),p(.001,80)])).status==='extent-limit');
 test('entrée inchangée et rapport sans coordonnées',()=>{const before=JSON.stringify(sparse),r=inspectCoverage(sparse);return JSON.stringify(sparse)===before&&r.coordinatesExported===false&&r.originalModified===false&&r.routeGuidanceActive===false&&!('distance' in r)&&!('lat' in r)&&!('lon' in r)&&r.shortEdges+r.sparseEdges+r.duplicateEdges===r.edges});
 test('résultat déterministe',()=>JSON.stringify(inspectCoverage(good))===JSON.stringify(inspectCoverage(good)));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
