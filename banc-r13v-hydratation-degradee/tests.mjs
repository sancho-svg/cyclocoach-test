import {createRollingEvidence} from './rolling-evidence.mjs';
import {createDegradedRehearsal} from './unified.mjs';
export function runTests(){
 const checks=[],test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name,ok})};
 const p=(x,y)=>({lat:49+y/111194.92664455874,lon:.2+x/(111194.92664455874*Math.cos(49*Math.PI/180)),ele:40});
 const f=(x,y,t,extra={})=>({...p(x,y),t,accuracy:2,speed:8,...extra});
 test('mouvement confirmé sans correspondance au parcours',()=>{const m=createRollingEvidence();let r;for(let i=0;i<10;i++)r=m.update(f(8*i,0,i*1000),i*1000);return r.kind==='moving'});
 test('immobilité malgré vitesse absente ne compte pas',()=>{const m=createRollingEvidence();for(let i=0;i<20;i++)if(m.update(f(0,0,i*1000,{speed:null}),i*1000).kind==='moving')return false;return true});
 test('vitesse native basse suspend immédiatement',()=>{const m=createRollingEvidence();for(let i=0;i<10;i++)m.update(f(8*i,0,i*1000),i*1000);return m.update(f(72,0,10000,{speed:0}),10000).kind==='still'});
 test('saut écarté et reprise non immédiate',()=>{const m=createRollingEvidence();for(let i=0;i<10;i++)m.update(f(8*i,0,i*1000),i*1000);return m.update(f(1000,0,10000),10000).kind==='unknown'&&m.update(f(1008,0,11000),11000).kind==='unknown'});
 test('signal périmé puis nouvelle confirmation',()=>{const m=createRollingEvidence();for(let i=0;i<10;i++)m.update(f(8*i,0,i*1000),i*1000);return m.update(f(80,0,10000),15000).kind==='unknown'&&m.update(f(128,0,16000),16000).kind==='unknown'});
 test('virage ne supprime pas automatiquement mouvement',()=>{const m=createRollingEvidence();let r;for(let i=0;i<14;i++)r=m.update(f(i<7?i*8:48,i<7?0:(i-6)*8,i*1000),i*1000);return r.kind==='moving'});
 const item={type:'trace',segments:[Array.from({length:21},(_,i)=>p(i*50,0))]},options={mode:'simulation',routeKey:'demo',prescriptionId:'p1',scope:'asphalt-only',elements:[]};
 const fresh=()=>createDegradedRehearsal(item,options),target=t=>({routeKey:'demo',prescriptionId:'p1',current:true,at:t,range:{low:93,high:96}});
 function run(m,start,end,position,consume=true){const out=[];for(let i=start;i<=end;i++){const t=i*1000;const x=position(i,t);m.update(x,t,target(t));if(consume){const a=m.take();if(a){out.push({type:a.type,t});m.finish(a,'ended')}}}return out}
 test('deux rappels en 21 min hors parcours fiable en mouvement',()=>{const m=fresh(),r=run(m,0,1260,(i,t)=>f(i*8,0,t));return r.length===2&&r.every(x=>x.type==='hydratation')&&r[0].t>=600000&&r[0].t<=615000&&r[1].t-r[0].t===600000});
 test('pas de rappel à l’arrêt même après 20 min',()=>{const m=fresh(),r=run(m,0,1200,(_,t)=>f(0,0,t,{speed:null}));return !r.length&&m.summary().rolling.rollingMs===0});
 test('pause et arrêt de pédalage immobile exclus du compteur',()=>{const m=fresh();run(m,0,300,(i,t)=>f(i*8,0,t));m.suspend();m.resume();const r=run(m,900,1200,(i,t)=>f((i-600)*8,0,t));return !r.length&&m.summary().rolling.rollingMs<600000});
 test('carrefour confirmé retarde hydratation sans la supprimer',()=>{
  const length=4900,points=[...Array.from({length:99},(_,i)=>p(0,i*50-length)),...Array.from({length:21},(_,i)=>p((i+1)*50,0))],route={type:'trace',segments:[points]},nodes=points.map((a,i)=>({type:'node',id:i+1,...a}));nodes.push({type:'node',id:900,...p(0,100)});
  const road=(id,ns,name)=>({type:'way',id,nodes:ns,tags:{highway:'residential',name}});
  const elements=[...nodes,road(1001,[...Array.from({length:99},(_,i)=>i+1),900],'Nord'),road(1002,Array.from({length:22},(_,i)=>i+99),'Est')];
  const m=createDegradedRehearsal(route,{...options,scope:'fixture-all-highways',elements});const r=run(m,0,740,(i,t)=>i*8<length?f(0,i*8-length,t):f(i*8-length,0,t));
  const water=r.filter(x=>x.type==='hydratation');return m.summary().road.events===1&&r.some(x=>x.type==='navigation')&&water.length===1&&water[0].t>620000&&water[0].t<650000;
 });
 test('mode silencieux ne rattrape pas les annonces',()=>{const m=fresh();for(let i=0;i<=620;i++){const t=i*1000;m.update(f(i*8,0,t),t,target(t),{voiceMode:'silencieux'})}const r=run(m,621,1000,(i,t)=>f(i*8,0,t));return !r.length});
 test('aucune annonce réelle ou position exportée',()=>{const m=fresh();run(m,0,620,(i,t)=>f(i*8,0,t));const s=m.summary();return !s.voiceSent&&!s.realAudioEnabled&&!s.motion.coordinatesExported&&!JSON.stringify(s).includes('"latitude"')});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
