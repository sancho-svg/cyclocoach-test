// Diagnostic de répétabilité. Les hauteurs ne proviennent que de sorties terminées.
import {forward} from '../banc-r20e-axes-routiers/lambert93.mjs';
import {bandOf} from '../terrain-guide-g9/range.mjs';

const finite=Number.isFinite;
const cell=(x,y)=>Math.floor(x/10)+','+Math.floor(y/10);
const offsets=[-50,-35,-20,-10,10,20,35,50];
const blank=(reason,count=0)=>({reason,count,grade40:null,grade100:null,qualified:false,target:null,voiceAllowed:false,navigationAuthorized:false,productionApproved:false});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function point(p){
 if(!p||!finite(p.time)||p.time<0||!finite(p.distance)||p.distance<0)return null;
 try{const [x,y]=forward(p.lat,p.lon);return {x,y,time:p.time,d:p.distance};}catch{return null;}
}
function step(a,b,vertical=false){
 if(!a||!b)return false;
 const dt=b.time-a.time,d=b.d-a.d,h=dist(a,b);
 return dt>=.25&&dt<=4&&d>=1.5*dt&&d<=25*dt&&h<=d+10&&h>=d-10&&
 (!vertical||(finite(a.z)&&finite(b.z)&&Math.abs(b.z-a.z)<10));
}
function sample(rows,i,delta,vertical){
 const sign=Math.sign(delta),goal=rows[i].d+delta;
 for(let j=i+sign;j>=0&&j<rows.length;j+=sign){
  const a=rows[j-sign],b=rows[j];
  if(!step(sign>0?a:b,sign>0?b:a,vertical))return null;
  if((b.d-goal)*sign>=0){
   const t=(goal-a.d)/(b.d-a.d);
   return {x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y),z:vertical?a.z+t*(b.z-a.z):null};
  }
 }
 return null;
}
function historyPoints(rows){
 return rows.map(p=>{
  const q=point(p);
  return q&&finite(p.alt)&&p.alt>-1000&&p.alt<5000?{...q,z:p.alt}:null;
 });
}
function windowAt(rows,i){
 const p=rows[i];if(!p)return null;
 const samples=offsets.map(delta=>sample(rows,i,delta,true));
 if(samples.some(v=>!v))return null;
 const short=(samples[5].z-samples[2].z)*2.5,long=samples[7].z-samples[0].z;
 return bandOf(short)===null||bandOf(long)===null?null:{p,samples,short,long};
}
// Le comparateur a accès aux hauteurs de la sortie évaluée après le calcul de toutes les estimations.
export function referenceWindows(rows){
 const points=historyPoints(rows);
 return points.map((_,i)=>{const w=windowAt(points,i);return w?{grade40:w.short,grade100:w.long}:null});
}
function index(rows){
 const grid=new Map(),points=historyPoints(rows);
 for(let i=0;i<points.length;i++){
  const w=windowAt(points,i);if(!w)continue;
  const k=cell(w.p.x,w.p.y);if(!grid.has(k))grid.set(k,[]);
  grid.get(k).push(w);
 }
 return grid;
}
function match(grid,p,tail){
 let hits=[];
 for(const a of [-10,0,10])for(const b of [-10,0,10]){
  const bucket=grid.get(cell(p.x+a,p.y+b))??[];
  if(bucket.length>512)return {ambiguous:true};
  for(const w of bucket){
   const d=dist(p,w.p);if(d>6)continue;
   const ds=tail.map((q,i)=>dist(q,w.samples[i]));
   if(ds.every(e=>e<=8))hits.push({w,score:d+ds.reduce((s,v)=>s+v,0)});
  }
 }
 if(!hits.length)return null;
 hits.sort((a,b)=>a.score-b.score);
 const best=hits[0].w;
 if(hits.some(h=>Math.abs(h.w.p.d-best.p.d)>20))return {ambiguous:true};
 return best;
}
function median(xs){
 const v=xs.slice().sort((a,b)=>a-b);
 return (v[(v.length-1)>>1]+v[v.length>>1])/2;
}
export class PastGrade {
 #start;#grids;#trail=[];#last=[];#lastClock=-Infinity;#lastFix=-Infinity;#result=blank('initial');
 constructor(history,start){
  if(!finite(start)||start<0||!Array.isArray(history)||history.length<2||history.length>11)throw Error('history-input');
  let budget=0;
  const bounds=history.map(rows=>{
   if(!Array.isArray(rows)||rows.length<2||rows.length>100000||(budget+=rows.length)>200000)throw Error('history-size');
   let last=-Infinity;
   for(const p of rows){
    if(!finite(p?.time)||p.time<0||p.time<=last||p.time>=start)throw Error('history-order');
    last=p.time;
   }
   return {start:rows[0].time,end:last,rows};
  }).sort((a,b)=>a.start-b.start);
  if(bounds.some((r,i)=>i>0&&r.start<=bounds[i-1].end))throw Error('overlapping-activities');
  this.#start=start;this.#grids=bounds.map(r=>index(r.rows));
 }
 #reset(why){this.#trail=[];this.#last=[];this.#result=blank(why);return {...this.#result};}
 #tick(now){
  if(!finite(now)||now<this.#lastClock||now<this.#start)return false;
  this.#lastClock=now;return true;
 }
 read(now){
  if(!this.#tick(now))return this.#reset('clock');
  if(now-this.#lastFix>4)return this.#reset('expired');
  return {...this.#result};
 }
 // Fix time and now are in seconds, using the same clock as historical records.
 // Only the explicit FIT replay mode permits unknown horizontal accuracy.
 observe(fix,now,{fitReplay=false}={}){
  if(!this.#tick(now))return this.#reset('clock');
  const p=point(fix);
  if(!p||p.time<this.#start||p.time>now||p.time<=this.#lastFix||now-p.time>4||
     !(fitReplay===true&&fix.accuracy==null||finite(fix.accuracy)&&fix.accuracy>0&&fix.accuracy<=8))return this.#reset('invalid-fix');
  this.#lastFix=p.time;
  const prev=this.#trail.at(-1);
  if(prev&&!step(prev,p))this.#reset('gap');
  this.#trail.push(p);
  while(this.#trail.length>2&&p.d-this.#trail[1].d>50)this.#trail.shift();
  const tail=offsets.slice(0,4).map(dx=>sample(this.#trail,this.#trail.length-1,dx,false));
  if(tail.includes(null)){this.#last=[];this.#result=blank('short-tail');return {...this.#result};}
  const hits=this.#grids.map(g=>match(g,p,tail));
  if(hits.some(w=>w?.ambiguous)){this.#last=[];this.#result=blank('loop');return {...this.#result};}
  const matched=hits.filter(Boolean);
  const old=this.#last;
  this.#last=hits.map((w,i)=>{
   if(!w)return null;
   const last=old[i],ds=last?w.p.d-last.d:0;
   const continuity=last&&ds>0&&Math.abs(ds-(p.d-prev.d))<=Math.max(6,(p.d-prev.d)*.65)&&w.p.time-last.t<=6;
   return {d:w.p.d,t:w.p.time,n:continuity?last.n+1:1};
  });
  const refuse=why=>{this.#result=blank(why,matched.length);return {...this.#result};};
  if(matched.length<2)return refuse('too-few-rides');
  // If previous visits took different branches ahead, suppress the estimate now.
  for(let i=0;i<matched.length;i++)for(let j=i+1;j<matched.length;j++)
   if(matched[i].samples.slice(4).some((q,k)=>dist(q,matched[j].samples[k+4])>10))return refuse('divergent-paths');
  if(this.#last.filter(h=>h&&h.n>=3).length<2)return refuse('unstable-match');
  const a=matched.map(w=>w.short),b=matched.map(w=>w.long);
  if(Math.max(...a)-Math.min(...a)>1.5||Math.max(...b)-Math.min(...b)>1)return refuse('spread');
  if(new Set([...a,...b].map(bandOf)).size!==1)return refuse('transition-or-threshold');
  this.#result={...blank('historical-candidate',matched.length),grade40:median(a),grade100:median(b)};
  return {...this.#result};
 }
}
