// Analyse locale conservatrice des nœuds OSM. Candidats de simulation, non instructions validées sur le terrain.
const R=6371000,rad=Math.PI/180,finite=Number.isFinite;
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const bearing=(a,b)=>Math.atan2(b[0]-a[0],a[1]-b[1])/rad;
const angle=(a,b)=>(b-a+540)%360-180;
const kinds=new Set('primary secondary tertiary unclassified residential living_street service cycleway primary_link secondary_link tertiary_link'.split(' '));
const valid=p=>p&&finite(p.lat)&&finite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
function proj(o,p){return [R*rad*(((p.lon-o.lon+540)%360)-180)*Math.cos(o.lat*rad),-R*rad*(p.lat-o.lat)];}
function along(m,k){const e=m.edges.find(e=>k<=e.k1&&k>=e.k0);if(!e||e.k1<=e.k0)return null;const t=(k-e.k0)/(e.k1-e.k0);return e.a.map((a,i)=>a+(e.b[i]-a)*t);}
function closest(p,e){const x=e.b[0]-e.a[0],y=e.b[1]-e.a[1],l=x*x+y*y;if(!l)return null;const t=Math.max(0,Math.min(1,((p[0]-e.a[0])*x+(p[1]-e.a[1])*y)/l));return {km:e.k0+t*(e.k1-e.k0),d:dist(p,[e.a[0]+t*x,e.a[1]+t*y])};}
const allowed=t=>kinds.has(t.highway)&&!['no','private','customers','destination','permit','delivery'].includes(t.access)&&!['no','private','dismount','use_sidepath'].includes(t.bicycle)&&!t['access:conditional']&&!t['bicycle:conditional']&&!t['oneway:conditional']&&!t.construction&&!['roundabout','circular'].includes(t.junction);
function direction(t,step,incoming){const one=t['oneway:bicycle']??t.oneway;if(!one||one==='no')return true;if(!['yes','1','true','-1'].includes(one))return false;return (one==='-1'?-1:1)===(incoming?-step:step);}
function armPoint(pts,i,step){let remain=15;for(let j=i+step;j>=0&&j<pts.length;j+=step){const a=pts[j-step],b=pts[j],len=dist(a,b);if(len>=remain)return a.map((v,k)=>v+(b[k]-v)*remain/len);remain-=len;}return null;}
function analyzeOrdinary(m,raw){const out={state:'donnees_absentes',waysWithNodes:0,junctions:0,ambiguous:0,events:[]};if(!m?.origin||!m.edges?.length||!Array.isArray(raw?.elements)||raw.remark)return out;
 const nodes=new Map(),blocked=new Set(),seenWays=new Set();let vertices=0;
 for(const w of raw.elements){if(w?.type!=='way'||!w.tags?.highway||seenWays.has(w.id))continue;seenWays.add(w.id);if(!Array.isArray(w.nodes)||!Array.isArray(w.geometry)||w.nodes.length!==w.geometry.length||w.nodes.length<2||!w.nodes.every(Number.isSafeInteger)||!w.geometry.every(valid))continue;vertices+=w.nodes.length;if(vertices>250000)return {...out,state:'limite_depassee',events:[]};out.waysWithNodes++;
 if(!allowed(w.tags)){for(const id of w.nodes)blocked.add(id);continue;}
 const pts=w.geometry.map(p=>proj(m.origin,p)),identity=String(w.tags.name??w.tags.ref??'').trim().toLowerCase();for(let i=0;i<pts.length;i++){const id=w.nodes[i];let n=nodes.get(id);if(!n){n={p:pts[i],arms:[]};nodes.set(id,n);}if(dist(n.p,pts[i])>1){blocked.add(id);continue;}for(const step of [-1,1]){const j=i+step;if(j<0||j>=pts.length)continue;const p=armPoint(pts,i,step);if(!p){ // short arms make the junction ambiguous; never invent their direction
 blocked.add(id);continue;}n.arms.push({way:w.id,identity,p,heading:bearing(n.p,p),in:direction(w.tags,step,true),out:direction(w.tags,step,false)});}}
 }
 if(!out.waysWithNodes)return out;out.state='analyse_locale';
 // Spatial index avoids comparing every junction to the entire trace.
 const grid=new Map(),cell=100,key=(x,y)=>x+':'+y;for(const e of m.edges){const x0=Math.floor((Math.min(e.a[0],e.b[0])-12)/cell),x1=Math.floor((Math.max(e.a[0],e.b[0])+12)/cell),y0=Math.floor((Math.min(e.a[1],e.b[1])-12)/cell),y1=Math.floor((Math.max(e.a[1],e.b[1])+12)/cell);if((x1-x0+1)*(y1-y0+1)>10000)return {...out,state:'limite_depassee',events:[]};for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){const k=key(x,y);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(e);}}
 for(const [id,n] of nodes){if(n.arms.length<3||blocked.has(id))continue;const near=(grid.get(key(Math.floor(n.p[0]/cell),Math.floor(n.p[1]/cell)))??[]);const hits=near.map(e=>closest(n.p,e)).filter(x=>x&&x.d<=8).sort((a,b)=>a.d-b.d);if(!hits.length)continue;out.junctions++;
 const best=hits[0];if(hits.some(h=>Math.abs(h.km-best.km)>.035)){out.ambiguous++;continue;}const k=best.km;if(k<.025||k>m.km-.025)continue;const before=along(m,k-.015),after=along(m,k+.015);if(!before||!after||dist(before,n.p)<8||dist(after,n.p)<8){out.ambiguous++;continue;}
 function choose(p,mode){const rows=n.arms.filter(a=>a[mode]).map(a=>({a,d:dist(a.p,p),ang:Math.abs(angle(a.heading,bearing(n.p,p)))})).filter(a=>a.d<=10&&a.ang<=28).sort((a,b)=>a.d-b.d);return rows.length===1?rows[0].a:null;}
 const a=choose(before,'in'),b=choose(after,'out');if(!a||!b||a===b){out.ambiguous++;continue;}const turn=angle(a.heading+180,b.heading);if(Math.abs(turn)<15||Math.abs(turn)>140||a.way===b.way)continue;
 const fork=Math.abs(turn)<40;
 if(fork&&!n.arms.some(c=>c!==a&&c!==b&&c.out&&Math.abs(angle(a.heading+180,c.heading))<=40&&Math.abs(angle(b.heading,c.heading))>=15&&Math.sign(angle(c.heading,b.heading))===Math.sign(turn)))continue;
 // A named/ref road identity must really change; a third distinct branch must exist.
 if(!a.identity||!b.identity||a.identity===b.identity||!n.arms.some(c=>c!==a&&c!==b&&c.out&&Math.abs(angle(c.heading,a.heading))>=30&&Math.abs(angle(c.heading,b.heading))>=(fork?15:30))){out.ambiguous++;continue;}
 out.events.push({km:k,side:turn>0?'droite':'gauche',type:fork?'bifurcation':'intersection'});
 }
 out.events.sort((a,b)=>a.km-b.km);const crowded=new Set();for(let i=1;i<out.events.length;i++)if(out.events[i].km-out.events[i-1].km<.06){crowded.add(i);crowded.add(i-1);}out.ambiguous+=crowded.size;out.events=out.events.filter((_,i)=>!crowded.has(i)).map((e,i)=>({...e,id:'intersection-'+i}));return out;
}

// Closed single-way rings only. No inference from shape alone. Exclude ambiguous exits.
function roadData(w){return w?.type==='way'&&w.tags?.highway&&Number.isSafeInteger(w.id)&&Array.isArray(w.nodes)&&Array.isArray(w.geometry)&&w.nodes.length===w.geometry.length&&w.nodes.length>=2&&w.nodes.every(Number.isSafeInteger)&&w.geometry.every(valid);}
function roadHits(m,p){const hits=m.edges.map(e=>closest(p,e)).filter(x=>x&&x.d<=6).sort((a,b)=>a.d-b.d);if(!hits.length||hits.some(h=>Math.abs(h.km-hits[0].km)>.025))return null;return hits[0].km;}
function atDistance(pts,lengths,d){let i=1;while(i<lengths.length-1&&lengths[i]<d)i++;const t=(d-lengths[i-1])/(lengths[i]-lengths[i-1]);return pts[i-1].map((v,j)=>v+(pts[i][j]-v)*t);}
function onRing(m,ring,byNode){const t=ring.tags;if(!kinds.has(t.highway)||!allowed({...t,junction:''})||!['yes','1','true','-1',undefined].includes(t['oneway:bicycle']??t.oneway))return null;
 const ids=ring.nodes.slice(0,-1),n=ids.length;if(n<4||n>250||ring.nodes[0]!==ring.nodes.at(-1)||new Set(ids).size!==n)return null;
 const pts=ring.geometry.slice(0,-1).map(p=>proj(m.origin,p));if(dist(pts[0],proj(m.origin,ring.geometry.at(-1)))>1)return null;
 const step=(t['oneway:bicycle']??t.oneway)==='-1'?-1:1,idx=i=>(i+n)%n;const arms=[];
 for(let i=0;i<n;i++){const ext=[];for(const w of byNode.get(ids[i])??[]){if(w.id===ring.id)continue;if(!roadData(w)||['roundabout','circular'].includes(w.tags.junction))return null;
 if(!allowed(w.tags)){if(['footway','steps','pedestrian'].includes(w.tags.highway)&&w.tags.bicycle!=='yes'&&w.tags.bicycle!=='designated')continue;return null;}
 const positions=w.nodes.flatMap((id,j)=>id===ids[i]?[j]:[]);if(positions.length!==1)return null;const j=positions[0],ps=w.geometry.map(p=>proj(m.origin,p));if(dist(ps[j],pts[i])>1)return null;for(const st of [-1,1]){if(j+st<0||j+st>=ps.length)continue;const p=armPoint(ps,j,st);if(!p)return null;ext.push({p,in:direction(w.tags,st,true),out:direction(w.tags,st,false)});}}
 if(ext.filter(a=>a.out).length>1||ext.filter(a=>a.in).length>1)return null;arms.push(ext);}
 const candidates=[];for(let i=0;i<n;i++){if(!arms[i].some(a=>a.in))continue;const k=roadHits(m,pts[i]);if(k===null||k<.02||k>m.km-.02)continue;const before=along(m,k-.015);if(!before||!arms[i].some(a=>a.in&&dist(a.p,before)<=7))continue;
 let path=[pts[i]],lengths=[0],count=0;for(let d=1;d<n;d++){const j=idx(i+step*d),p=pts[j],len=dist(path.at(-1),p);if(len<.1)break;path.push(p);lengths.push(lengths.at(-1)+len);if(lengths.at(-1)>500)break;if(!arms[j].some(a=>a.out))continue;count++;const end=roadHits(m,p);if(end===null||end<=k||end>m.km-.02)continue;const after=along(m,end+.015);if(!after||!arms[j].some(a=>a.out&&dist(a.p,after)<=7))continue;
 const l=lengths.at(-1),travel=(end-k)*1000;if(Math.abs(travel-l)>Math.max(7,l*.12))continue;let ok=true;for(let v=0;v<=Math.ceil(l/4);v++){const f=v/Math.ceil(l/4),q=along(m,k+(end-k)*f);if(!q||dist(q,atDistance(path,lengths,l*f))>6){ok=false;break;}}
 if(ok)candidates.push({type:'rond_point',km:k,endKm:end,exit:count});}}
 return candidates.length===1?candidates[0]:null;
}
export function analyzeJunctions(m,raw){const p=analyzeOrdinary(m,raw);p.roundaboutsExamined=0;p.roundaboutsRejected=0;if(p.state!=='analyse_locale')return p;const ways=raw.elements.filter(w=>w?.type==='way'&&w.tags?.highway),byNode=new Map();for(const w of ways)if(Array.isArray(w.nodes))for(const id of new Set(w.nodes)){if(!byNode.has(id))byNode.set(id,[]);byNode.get(id).push(w);}const rings=[];for(const w of ways){if(w.tags.junction!=='roundabout')continue;if(++p.roundaboutsExamined>500){p.roundaboutsRejected++;break;}const e=roadData(w)?onRing(m,w,byNode):null;if(e)rings.push(e);else p.roundaboutsRejected++;}
 const all=[...p.events.filter(e=>!rings.some(r=>e.km>=r.km-.06&&e.km<=r.endKm+.06)),...rings].sort((a,b)=>a.km-b.km);const crowded=new Set();for(let i=1;i<all.length;i++)if(all[i].km-(all[i-1].endKm??all[i-1].km)<.06){crowded.add(i);crowded.add(i-1);}p.ambiguous+=crowded.size;p.events=all.filter((_,i)=>!crowded.has(i)).map((e,i)=>({...e,id:'intersection-'+i}));return p;}
export const nextJunction=(p,k)=>p?.events.find(e=>e.km>=k)??null;
const ordinal=n=>n===1?'première':({2:'deuxième',3:'troisième',4:'quatrième',5:'cinquième',6:'sixième'})[n]??n+'e';
export function label(e){return e.type==='rond_point'?'Rond-point, '+ordinal(e.exit)+' sortie':e.type==='bifurcation'?'Bifurquez à '+e.side:'Tournez à '+e.side;}
export function junctionAlert(plan,q,seen){if(q?.etat!=='roule'||!finite(q.km))return null;const e=nextJunction(plan,q.km);if(!e)return null;const d=Math.max(0,Math.round((e.km-q.km)*1000));if(d>150)return null;const id=e.id+(d<=25?'-imminente':'-approche');if(seen.has(id))return null;const pre='Dans '+Math.max(30,Math.round(d/10)*10)+' mètres, ';return {id,text:d<=25?label(e)+'.':pre+(e.type==='rond_point'?'rond-point, '+ordinal(e.exit)+' sortie':e.type==='bifurcation'?'bifurquez à '+e.side:'à '+e.side)+'.'};}
export function priority(plan,q,seen,{enabled=true,busy=false,active=null}={}){const road=enabled?junctionAlert(plan,q,seen):null;const hold=q?.etat!=='arrivee'&&finite(q?.km)&&(plan?.events??[]).some(e=>q.km>=e.km-.150000001&&q.km<=(e.endKm??e.km)+.030000001);const preempt=!!(road&&busy&&active!==road.id&&(!String(active??'').startsWith('intersection-')||road.id.endsWith('-imminente')));return {road:road&&(!busy||preempt)?road:null,preempt,hold,secondary:enabled&&!busy&&!road&&!hold};}
export function safeJunctions(p,started=0,ended=0){return {etat:p?.state??'donnees_absentes',voiesAvecNoeuds:p?.waysWithNodes??0,intersectionsExaminees:p?.junctions??0,casAmbigusEcartes:p?.ambiguous??0,manoeuvresCandidates:p?.events.length??0,rondsPointsExamines:p?.roundaboutsExamined??0,rondsPointsEcartes:p?.roundaboutsRejected??0,rondsPointsCandidats:p?.events.filter(e=>e.type==='rond_point').length??0,bifurcationsCandidates:p?.events.filter(e=>e.type==='bifurcation').length??0,annoncesLancees:started,annoncesTerminees:ended,source:'noeuds_communs_OSM_et_trace_locale',simulationUniquement:true,restrictionsVirageVerifiees:false,validationNavigation:false,coordonneesMasquees:true};}
