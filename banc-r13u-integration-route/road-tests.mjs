import {commonRoadModel,prepareRoadShadow} from './road-shadow.mjs';
import {prepareTrace} from '../banc-r12n-recovery/matching.mjs';
import {DISTANCE_BASIS} from '../banc-r13p-profil-ascension/profile.mjs';
export function runRoadTests(){
 const checks=[],test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name,ok})};
 const p=(x,y)=>({lat:49+y/111194.92664455874,lon:.2+x/(111194.92664455874*Math.cos(49*Math.PI/180))});
 const pts=[p(0,-100),p(0,0),p(100,0)],item={type:'trace',segments:[pts]};
 const nodes=[{type:'node',id:1,...pts[0]},{type:'node',id:2,...pts[1]},{type:'node',id:3,...pts[2]},{type:'node',id:4,...p(0,100)}];
 const way=(id,ns,name,extra={})=>({type:'way',id,nodes:ns,tags:{highway:'residential',name,...extra}});
 const elements=[...nodes,way(11,[1,2,4],'Nord'),way(12,[2,3],'Est')];
 const options={mode:'simulation',routeRevision:'demo',scope:'fixture-all-highways',elements},fresh=(x={})=>prepareRoadShadow(item,{...options,...x});
 const progress=(alongM,extra={})=>({simulation:true,routeRevision:'demo',distanceBasis:DISTANCE_BASIS,direction:'forward',reliable:true,alongM,at:1000,uncertaintyM:2,...extra});
 test('référentiel longitudinal identique',()=>Math.abs(commonRoadModel(item).km*1000-prepareTrace(item).approximateLengthM)<1e-6);
 test('carrefour identifié par nœud partagé',()=>fresh().summary().events===1);
 test('manoeuvre droite candidate sur le référentiel commun',()=>{const r=fresh().assess(progress(60),1000);return r.state==='hold'&&r.candidate?.text==='Dans 40 mètres, à droite.'});
 test('seuil 25 m ambigu interdit instruction mais conserve priorité',()=>{const r=fresh().assess(progress(75),1000);return r.state==='hold'&&r.candidate===null});
 test('instruction imminente à 10 m',()=>fresh().assess(progress(90),1000).candidate?.text==='Tournez à droite.');
 test('après intersection aucune fausse clearance',()=>fresh().assess(progress(180),1000).state==='unknown');
 test('cache filtré ne devient pas preuve routière',()=>{const r=fresh({scope:'asphalt-only'});return !r.summary().events&&r.assess(progress(60),1000).state==='unknown'});
 test('nœud manquant refusé',()=>fresh({elements:elements.filter(x=>x.id!==4)}).summary().reason==='map-incomplete');
 test('restriction refusée sans inventer manoeuvre',()=>fresh({elements:[...elements,{type:'relation',id:100,members:[{type:'way',ref:11}],tags:{type:'restriction'}}]}).summary().reason==='restriction-or-barrier');
 test('voie conditionnelle refuse le pilote',()=>fresh({elements:elements.map(x=>x.id===12?{...x,tags:{...x.tags,'bicycle:conditional':'no @ (Mo)'}}:x)}).summary().reason==='road-unqualified');
 test('progression inverse ou périmée refusée',()=>fresh().assess(progress(60,{direction:'backward'}),1000).state==='unknown'&&fresh().assess(progress(60),5000).state==='unknown');
 test('révision et distance étrangères refusées',()=>fresh().assess(progress(60,{routeRevision:'other'}),1000).state==='unknown'&&fresh().assess(progress(60,{distanceBasis:'other'}),1000).state==='unknown');
 test('entrée réelle refusée',()=>{try{fresh({mode:'live'});return false}catch{return true}});
 test('sources intactes et rapport sans coordonnées',()=>{const b=JSON.stringify([item,elements]),r=fresh();r.assess(progress(60),1000);const s=r.summary();return JSON.stringify([item,elements])===b&&!s.coordinatesExported&&!s.clearanceProven&&!JSON.stringify(s).includes('"lat"')});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}

