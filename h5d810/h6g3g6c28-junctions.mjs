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
export function analyzeJunctions(m,raw){const out={state:'donnees_absentes',waysWithNodes:0,junctions:0,ambiguous:0,events:[]};if(!m?.origin||!m.edges?.length||!Array.isArray(raw?.elements)||raw.remark)return out;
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
 const a=choose(before,'in'),b=choose(after,'out');if(!a||!b||a===b){out.ambiguous++;continue;}const turn=angle(a.heading+180,b.heading);if(Math.abs(turn)<40||Math.abs(turn)>140||a.way===b.way)continue;
 // A named/ref road identity must really change; a third distinct branch must exist.
 if(!a.identity||!b.identity||a.identity===b.identity||!n.arms.some(c=>c!==a&&c!==b&&c.out&&Math.abs(angle(c.heading,a.heading))>=30&&Math.abs(angle(c.heading,b.heading))>=30)){out.ambiguous++;continue;}
 out.events.push({km:k,side:turn>0?'droite':'gauche'});
 }
 out.events.sort((a,b)=>a.km-b.km);const crowded=new Set();for(let i=1;i<out.events.length;i++)if(out.events[i].km-out.events[i-1].km<.06){crowded.add(i);crowded.add(i-1);}out.ambiguous+=crowded.size;out.events=out.events.filter((_,i)=>!crowded.has(i)).map((e,i)=>({...e,id:'intersection-'+i}));return out;
}
export function nextJunction(plan,km){return plan?.events.find(e=>e.km>=km)??null;}
export function junctionAlert(plan,q,seen){if(q?.etat!=='roule'||!finite(q.km))return null;const e=nextJunction(plan,q.km);if(!e)return null;const d=Math.max(0,Math.round((e.km-q.km)*1000));if(d>150)return null;const id=e.id+(d<=25?'-imminente':'-approche');if(seen.has(id))return null;return {id,text:d<=25?'Tournez à '+e.side+'.':'Dans '+Math.max(30,Math.round(d/10)*10)+' mètres, à '+e.side+'.'};}
export function safeJunctions(p,started=0,ended=0){return {etat:p?.state??'donnees_absentes',voiesAvecNoeuds:p?.waysWithNodes??0,intersectionsExaminees:p?.junctions??0,casAmbigusEcartes:p?.ambiguous??0,manoeuvresCandidates:p?.events.length??0,annoncesLancees:started,annoncesTerminees:ended,source:'noeuds_communs_OSM_et_trace_locale',simulationUniquement:true,restrictionsVirageVerifiees:false,validationNavigation:false,coordonneesMasquees:true};}
