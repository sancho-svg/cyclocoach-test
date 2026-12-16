import {createUnifiedRoadRehearsal} from './unified.mjs';
import {prepareRoadShadow} from './road-shadow.mjs';
import {DISTANCE_BASIS} from '../banc-r13p-profil-ascension/profile.mjs';
import {runRoadTests} from './road-tests.mjs';
export function runTests(){
 const checks=[...runRoadTests().checks],test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name,ok})};
 const p=(x,y,ele)=>({lat:49+y/111194.92664455874,lon:.2+x/(111194.92664455874*Math.cos(49*Math.PI/180)),ele});
 // From south, turn east at 200 m, then climb until 800 m.
 const points=[...Array.from({length:5},(_,i)=>p(0,i*50-200,40)),...Array.from({length:16},(_,i)=>p((i+1)*50,0,40+Math.min(i+1,12)*3))];
 const item={type:'trace',segments:[points]};
 const nodes=points.map((a,i)=>({type:'node',id:i+1,...a}));nodes.push({type:'node',id:100,...p(0,100,40)});
 const way=(id,ns,name,extra={})=>({type:'way',id,nodes:ns,tags:{highway:'residential',name,...extra}});
 const elements=[...nodes,way(1001,[1,2,3,4,5,100],'Nord'),way(1002,Array.from({length:17},(_,i)=>i+5),'Est')];
 const options={mode:'simulation',routeKey:'demo',prescriptionId:'p1',scope:'fixture-all-highways',elements};
 const fresh=(extra={})=>createUnifiedRoadRehearsal(item,{...options,...extra});
 const target=t=>({routeKey:'demo',prescriptionId:'p1',current:true,at:t,range:{low:89,high:91}});
 const fix=(m,t)=>({...m<200?p(0,m-200,40):p(m-200,0,40),t,accuracy:2,speed:8});
 function traverse(m,end=1000,{consume=true}={}){const messages=[],frames=[];for(let x=0,t=1000;x<=end;x+=8,t+=1000){frames.push(m.update(fix(x,t),t,target(t)));if(consume){const a=m.take();if(a){messages.push(a.text);m.finish(a,'ended')}}}return {messages,frames}}
 test('même matcher alimente carrefour réel du jeu fictif',()=>{const m=fresh(),r=traverse(m);return m.summary().road.events===1&&r.messages.some(t=>t.includes('à droite'))&&m.summary().roadOffered>=1});
 test('instruction imminente et approche distinctes',()=>{const m=fresh(),r=traverse(m);return r.messages.some(t=>t.startsWith('Dans '))&&r.messages.includes('Tournez à droite.')});
 test('profil et cadence affichés malgré incertitude routière',()=>{const m=fresh(),r=traverse(m);return r.frames.some(f=>f.mode==='ascent'&&f.scene.cadence==='89–91')&&r.frames.at(-1).mode==='map'});
 test('aucune montée vocale faute de preuve route dégagée',()=>{const m=fresh(),r=traverse(m);return !r.messages.includes('Montée à venir.')&&m.summary().ascentOffered===0});
 test('carte asphalte seule interdit manoeuvre',()=>{const m=fresh({scope:'asphalt-only'}),r=traverse(m);return r.messages.length===0&&m.summary().roadUnknown===r.frames.length});
 test('restriction vehicle=no non ignorée',()=>{const m=fresh({elements:elements.map(x=>x.id===1002?{...x,tags:{...x.tags,vehicle:'no'}}:x)});return m.summary().road.reason==='road-unqualified'&&traverse(m).messages.length===0});
 test('coordonnées et progressions privées absentes du rapport',()=>{const m=fresh();traverse(m);const s=m.summary(),j=JSON.stringify(s);return !s.coordinatesExported&&!s.privateProgressExported&&!s.voiceSent&&!s.road.clearanceProven&&!j.includes('"lat"')&&!j.includes('"lon"')&&!j.includes('approximateAlongM')});
 test('GPS réel non autorisé',()=>{try{fresh({mode:'live'});return false}catch{return true}});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
