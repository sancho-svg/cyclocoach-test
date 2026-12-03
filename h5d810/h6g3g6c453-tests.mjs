import {model,prepare,initial,step,pause,announce,acknowledge,current,deviation,candidateLocal,candidateOnline,startReturn,rejoin,nextManeuver,mapScale} from './h6g3g6c453-nav.mjs';import {analyzeRelief} from './h6g3g6c42-relief.mjs';import {prepareStrategy} from './h6g3g6c43-strategy.mjs';import {planMap} from './h6g3g6c44-map.mjs';
export function demoFixture(){const p=(x,y=0)=>({lat:48+y/111195,lon:0+x/(111195*Math.cos(48*Math.PI/180)),ele:x*.05});const item={type:'trace',segments:[Array.from({length:101},(_,i)=>p(i*100))]};const strategy=prepareStrategy(analyzeRelief(item),{fatigue:2});const plan=planMap(item);const nodes=[{type:'node',id:1,...p(0)},{type:'node',id:2,...p(250)},{type:'node',id:3,...p(0,250)}];const raw={elements:[...nodes,{type:'way',id:4,nodes:[3,1,2],tags:{highway:'residential',surface:'asphalt'}}]};const records=plan.zones.map(z=>({zoneId:z.id,bytes:1000,raw}));return {point:p,item,strategy,nodes,records};}
export async function runNavigationTests(){
const results=[];const assert={equal:(a,b)=>{if(a!==b)throw Error(`${a} != ${b}`);},ok:a=>{if(!a)throw Error('Assertion');},deepEqual:(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error('Valeurs différentes');},throws:f=>{let caught=false;try{f();}catch{caught=true;}if(!caught)throw Error('Refus attendu');},rejects:async(f,re)=>{try{await f;}catch(e){if(re.test(String(e)))return;throw e;}throw Error('Refus attendu');}};
const {point:p,item,strategy,nodes,records}=demoFixture();const ctx=prepare(item,strategy,1000,records);function test(name,fn){try{fn();results.push([name,true]);}catch(e){results.push([name,false,String(e)]);}}const s=initial();
test('Trace conservée',()=>assert.equal(item.segments[0].length,101));test('Distance cohérente',()=>assert.ok(Math.abs(ctx.m.km-10)<.01));test('Refus rte',()=>assert.throws(()=>model({...item,type:'itineraire'})));test('Refus lacune',()=>assert.throws(()=>model({...item,segments:[[p(0),p(300)]]})));test('Refus segments multiples',()=>assert.throws(()=>model({...item,segments:[[p(0),p(100)],[p(100),p(200)]]})));test('Refus carte absente',()=>assert.throws(()=>prepare(item,strategy,1000,[])));test('Refus fatigue inconnue',()=>assert.throws(()=>prepare(item,prepareStrategy(analyzeRelief(item)),1000,records)));test('Refus douleur',()=>assert.throws(()=>prepare(item,prepareStrategy(analyzeRelief(item),{fatigue:2,pain:true}),1000,records)));test('Simulation uniquement',()=>assert.equal(ctx.navigationValidated,false));test('Cadence en montée',()=>assert.deepEqual(current(ctx,s).target,[89,91]));test('Temps roulé',()=>assert.equal(step(ctx,s,60).activeSec,60));test('Pause exclue',()=>assert.equal(pause(s,300).activeSec,0));test('Hydratation avant seuil',()=>assert.equal(step(ctx,s,599).pending,0));test('Hydratation seuil',()=>assert.equal(step(ctx,s,600).pending,1));test('Hydratation acquittée',()=>assert.equal(acknowledge(step(ctx,s,600),{kind:'water'}).pending,0));test('Hydratation suivante',()=>assert.equal(step(ctx,step(ctx,s,600),600).pending,2));test('Annonce eau',()=>assert.equal(announce(ctx,step(ctx,s,600)).text,'Hydratation.'));test('Priorité route',()=>{const c={...ctx,junctions:{events:[{km:2.55,id:'x',type:'bifurcation',side:'droite'}]}};assert.equal(announce(c,step(ctx,s,600)).kind,'road');});test('Écart simulé',()=>assert.equal(deviation(ctx,s).mode,'off'));const off=deviation(ctx,s);test('Pas de cadence hors trace',()=>assert.equal(current(ctx,off).target,null));test('Pas de mouvement hors trace',()=>assert.throws(()=>step(ctx,off)));const r=candidateLocal(ctx,off);test('Retour au même km',()=>assert.equal(r.targetKm,0));test('Refus raccourci',()=>assert.throws(()=>startReturn(ctx,off,{...r,targetKm:1})));const rs=startReturn(ctx,off,r);test('Retour conserve horloge',()=>assert.equal(rs.nextHydration,600));test('Retour sans cadence',()=>assert.equal(current(ctx,rs).target,null));test('Retour incomplet refusé',()=>assert.throws(()=>rejoin(rs)));const end=step(ctx,rs,600);test('Retour terminé',()=>assert.equal(end.mode,'attente-retour'));test('Retour sans saut',()=>assert.equal(rejoin(end).km,0));test('Temps retour compté',()=>assert.ok(end.activeSec>0));test('Trace originale inchangée',()=>assert.equal(ctx.m.edges.length,100));try{await assert.rejects(candidateOnline(ctx,off,{consent:false,fetcher:()=>{throw Error('réseau inattendu')}}),/Autorisation/);results.push(['Consentement en ligne',true]);}catch(e){results.push(['Consentement en ligne',false,String(e)]);}
 test('Refus raccord non jointif',()=>assert.throws(()=>startReturn(ctx,off,{...r,points:r.points.map((p,i)=>i===0?[p[0]+4,p[1]]:p)})));
 test('Refus zone sans route',()=>assert.throws(()=>prepare(item,strategy,1000,records.map(v=>({...v,raw:{elements:nodes}})))));
 test('Pause ne réinitialise pas hydratation',()=>{const t=step(ctx,s,599);assert.equal(step(ctx,pause(t,300),1).pending,1);});
 test('Aucune cadence à arrivée',()=>{let t=s;while(t.mode==='trace')t=step(ctx,t,600);assert.equal(current(ctx,t).target,null);});
 return results;}
// A second independent fixture: a named T-junction on the main trace and another on the return.
export function turnsFixture(){
 const R=6371000,rad=Math.PI/180,lat=48,lon=0;
 const p=(x,y,z=0)=>({lat:lat-y/R/rad,lon:lon+x/R/rad/Math.cos(lat*rad),ele:z});
 const points=[...Array.from({length:6},(_,i)=>p(i*100,0,i*5)),...Array.from({length:6},(_,i)=>p(500,-(i+1)*100,30+i*5))];
 const item={type:'trace',segments:[points]},strategy=prepareStrategy(analyzeRelief(item),{fatigue:2});
 const coords=[[0,0],[500,0],[500,-600],[800,0],[-150,200],[0,200],[150,200]];
 const nodes=coords.map(([x,y],i)=>({type:'node',id:i+1,...p(x,y)}));
 const way=(id,ns,name)=>({type:'way',id,nodes:ns,tags:{highway:'residential',surface:'asphalt',name}});
 const raw={elements:[...nodes,way(11,[1,2],'A'),way(12,[2,3],'B'),way(13,[2,4],'C'),way(14,[5,6],'D'),way(15,[6,1],'E'),way(16,[6,7],'F')]};
 const records=planMap(item).zones.map(z=>({zoneId:z.id,bytes:1000,raw}));return {item,strategy,records};
}
export function runPrecisionTests(){const out=[];function check(name,fn){try{if(!fn())throw Error('Assertion');out.push([name,true]);}catch(e){out.push([name,false,String(e)]);}}
 const f=demoFixture(),c=prepare(f.item,f.strategy,1000,f.records),i=initial(),o=deviation(c,i),r=startReturn(c,o,candidateLocal(c,o));
 const back=step(c,r,60),joined=rejoin(back);let t=joined;for(let j=0;j<9;j++)t=step(c,t,60);
 check('Raccordement 250 m : 60 s au millième',()=>back.activeSec===60);
 check('Rappel exact après raccordement et neuf minutes',()=>t.activeSec===600&&t.pending===1&&announce(c,t)?.kind==='water');
 check('Affichage exact après une minute',()=>current(c,joined).nextHydrationSec===540);
 check('Pause après raccordement : compteur intact',()=>current(c,pause(joined,300)).nextHydrationSec===540);
 check('Pas de rappel à 599,999 s',()=>step(c,i,599.999).pending===0);
 check('Rappel à 600,000 s',()=>step(c,step(c,i,599.999),.001).pending===1);
 check('Deux rappels aux seuils sans dérive',()=>step(c,acknowledge(t,announce(c,t)),600).pending===1);
 check('Temps limité à la distance restante',()=>{let s=initial();s=step(c,s,600);s=step(c,s,600);s=step(c,s,600);s=step(c,s,599);s=step(c,s,60);return s.mode==='arrivee'&&s.activeSec<2401&&s.activeSec>2399;});
 check('Raccordement rectiligne : aucune direction inventée',()=>r.returnPath.junctions.events.length===0);
 const f2=turnsFixture(),c2=prepare(f2.item,f2.strategy,1000,f2.records);
 check('Virage sur trace : candidat gauche',()=>c2.junctions.events.length===1&&c2.junctions.events[0].side==='gauche');
 check('Annonce approche trace',()=>announce(c2,step(c2,i,90))?.text.includes('gauche'));
 check('Annonce imminente trace',()=>announce(c2,step(c2,i,115))?.text==='Tournez à gauche.');
 check('Orientation change après le virage',()=>Math.abs(current(c2,step(c2,i,130)).heading-current(c2,step(c2,i,90)).heading)>1);
 const o2=deviation(c2,i),r2=startReturn(c2,o2,candidateLocal(c2,o2));
 check('Retour avec intersection : candidat gauche',()=>r2.returnPath.junctions.events.length===1&&r2.returnPath.junctions.events[0].side==='gauche');
 check('Annonce de retour distincte de trace',()=>announce(c2,step(c2,r2,5))?.id.startsWith('retour-'));
 check('Annonce imminente sur raccordement',()=>announce(c2,step(c2,r2,32))?.text==='Tournez à gauche.');
 check('Orientation change sur raccordement',()=>Math.abs(current(c2,step(c2,r2,40)).heading-current(c2,step(c2,r2,5)).heading)>1);
 check('Priorité direction sur hydratation en retour',()=>announce(c2,{...step(c2,r2,5),pending:1})?.kind==='road');
 check('Acquittement direction ne consomme pas hydratation',()=>{const s={...step(c2,r2,5),pending:1};return acknowledge(s,announce(c2,s)).pending===1;});
 check('Pas de répétition approche déjà acquittée',()=>{const s=step(c2,r2,5),a=announce(c2,s);return a&&announce(c2,acknowledge(s,a))===null;});
 return out;}

export function runDisplayTests(){const out=[];function check(name,fn){try{if(!fn())throw Error('Assertion');out.push([name,true]);}catch(e){out.push([name,false,String(e)]);}}
 const f=turnsFixture(),c=prepare(f.item,f.strategy,1000,f.records),i=initial(),o=deviation(c,i),r=startReturn(c,o,candidateLocal(c,o)),end=step(c,r,600),j=rejoin(end),a=announce(c,j),q=acknowledge(j,a);
 check('Retour : annonce créée à la confirmation',()=>a?.kind==='rejoin'&&a.text==='Parcours retrouvé.');
 check('Pas de retour annoncé avant confirmation',()=>announce(c,end)===null);
 check('Retour : lecture non acquittée conservée',()=>announce(c,j)?.id===a.id);
 check('Retour : acquittement unique',()=>announce(c,q)===null);
 check('Retour : acquittement périmé sans effet',()=>acknowledge(j,{kind:'rejoin',id:'bad'})===j);
 check('Retour : hydratation intacte',()=>acknowledge({...j,pending:1},a).pending===1);
 check('Retour : priorité à la direction',()=>announce({...c,junctions:{events:[{km:.02,id:'x',type:'intersection',side:'gauche'}]}},j)?.kind==='road');
 check('Retour : hydratation disponible après confirmation',()=>announce(c,acknowledge({...j,pending:1},a))?.kind==='water');
 check('Retour : annonce obsolète après déplacement',()=>announce(c,step(c,j,31))?.kind!=='rejoin');
 check('Retour : nouvelle déviation retire la confirmation périmée',()=>deviation(c,j).rejoinNotice===null);
 check('Retour : nouvelle confirmation identifiant distinct',()=>announce(c,rejoin(step(c,startReturn(c,deviation(c,q),candidateLocal(c,deviation(c,q))),600)))?.id!==a.id);
 check('Retour : horloge et cadence intactes',()=>j.activeSec===84&&current(c,j).nextHydrationSec===516&&current(c,j).target.join('-')==='89-91');
 check('Distance initiale manœuvre connue',()=>Math.round(nextManeuver(c,i).distanceM)===500);
 const near=step(c,i,115),m=nextManeuver(c,near);
 check('Distance imminente exacte au mètre',()=>Math.round(m.distanceM)===21&&m.near&&m.symbol==='↰');
 check('Manœuvre affichée après acquittement vocal',()=>nextManeuver(c,acknowledge(near,announce(c,near))).id===m.id);
 check('Manœuvre franchie : indication effacée',()=>nextManeuver(c,step(c,near,30))===null);
 check('Raccordement : distance sur le retour',()=>Math.round(nextManeuver(c,r).distanceM)===150);
 check('Raccordement : distance à 30 s',()=>Math.round(nextManeuver(c,step(c,r,30)).distanceM)===25);
 check('Hors trace et attente retour : aucune direction inventée',()=>nextManeuver(c,o)===null&&nextManeuver(c,end)===null);
 check('Zoom de base et rapprochement progressif',()=>mapScale(null)===.65&&mapScale(nextManeuver(c,i))===.65&&mapScale(m)>mapScale(nextManeuver(c,step(c,i,90)))&&mapScale(m)<=1.8);
 check('Zoom revient au niveau de base après virage',()=>mapScale(nextManeuver(c,step(c,near,30)))===.65);
 check('Rond-point : sortie identifiée sans côté inventé',()=>{const v=nextManeuver({...c,junctions:{events:[{km:.1,endKm:.2,id:'ring',type:'rond_point',exit:2}]}}, {...i,km:.15});return v.inside&&v.exit===2&&Math.round(v.distanceM)===50&&v.symbol==='⟳';});
 return out;}
