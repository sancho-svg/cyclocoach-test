// H6-E1: descriptive matched comparisons; no writes and no prescription changes.
export const policy=Object.freeze({rawSeconds:300,matchedSeconds:180,cellSeconds:20,days:3,margin:.02,agreement:2/3});
export const labels=['0 %','1–2 %','3–4 %','5–6 %','7–8 %','9–10 %','11 % et +'];
const finite=Number.isFinite;
export const rpmLabel=x=>`${x}–${x+4}`;
export function compactLab(lab){if(!Array.isArray(lab)||lab.length!==7)throw Error('Laboratoire FIT absent');return lab.map(b=>{if(!Array.isArray(b))throw Error('Strate FIT invalide');return b.filter(q=>Number.isInteger(q.rpm)&&q.rpm>=0&&q.rpm<=200&&Number.isInteger(q.hr)&&q.hr>=35&&q.hr<=220&&Number.isInteger(q.grade)&&q.grade>=-1&&q.grade<=35&&finite(q.seconds)&&q.seconds>0&&finite(q.meters)&&q.meters>0&&finite(q.gain)&&q.gain>=0&&finite(q.hrSum)&&q.hrSum/q.seconds>=35&&q.hrSum/q.seconds<=220).map(({rpm,hr,grade,seconds,meters,gain,hrSum})=>({rpm,hr,grade,seconds,meters,gain,hrSum}));});}
function raw(){return {seconds:0,meters:0,gain:0,hrSum:0,rides:new Set(),days:new Set()};}
function pair(){return {seconds:0,aSpeed:0,bSpeed:0,aVam:0,bVam:0,aHr:0,bHr:0,byDay:new Map(),rides:new Set()};}
export function summarize(rows,band,hrMin=35,hrMax=220){
 if(!Number.isInteger(band)||band<0||band>6)throw Error('Pente invalide');
 const totals=new Map(),pairs=new Map();
 for(const r of rows){const day=r.day,byStratum=new Map();for(const q of r.lab[band]){
  // HR bin must be wholly in the selected interval (except upper valid 220).
  if(q.hr<hrMin||Math.min(q.hr+4,220)>hrMax)continue;
  const t=totals.get(q.rpm)??raw();totals.set(q.rpm,t);t.seconds+=q.seconds;t.meters+=q.meters;t.gain+=q.gain;t.hrSum+=q.hrSum;t.rides.add(r.id);t.days.add(day);
  const k=`${q.grade}:${q.hr}`,m=byStratum.get(k)??new Map();byStratum.set(k,m);const old=m.get(q.rpm);if(old){for(const x of ['seconds','meters','gain','hrSum'])old[x]+=q[x];}else m.set(q.rpm,{...q});
 }
 for(const m of byStratum.values()){const a=[...m.values()].filter(q=>q.seconds>=policy.cellSeconds).sort((x,y)=>x.rpm-y.rpm);for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){
  const x=a[i],y=a[j],w=Math.min(x.seconds,y.seconds),key=`${x.rpm}:${y.rpm}`,p=pairs.get(key)??pair();pairs.set(key,p);p.seconds+=w;p.rides.add(r.id);
  const ds=(x.meters/x.seconds-y.meters/y.seconds)*3.6,dv=(x.gain/x.seconds-y.gain/y.seconds)*3600;
  p.aSpeed+=w*x.meters/x.seconds*3.6;p.bSpeed+=w*y.meters/y.seconds*3.6;p.aVam+=w*x.gain/x.seconds*3600;p.bVam+=w*y.gain/y.seconds*3600;p.aHr+=w*x.hrSum/x.seconds;p.bHr+=w*y.hrSum/y.seconds;
  const d=p.byDay.get(day)??{seconds:0,ds:0,dv:0};d.seconds+=w;d.ds+=w*ds;d.dv+=w*dv;p.byDay.set(day,d);
 }} }
 const rawRows=[...totals.entries()].sort((a,b)=>a[0]-b[0]).map(([rpm,t])=>({rpm,seconds:t.seconds,rides:t.rides.size,days:t.days.size,speed:t.meters*3.6/t.seconds,vam:band?t.gain*3600/t.seconds:null,hr:t.hrSum/t.seconds,eligible:t.seconds>=policy.rawSeconds&&t.days.size>=policy.days}));
 const comparisons=[...pairs.entries()].map(([key,p])=>{const [a,b]=key.split(':').map(Number),days=[...p.byDay.values()],w=p.seconds;return {a,b,seconds:w,days:days.length,rides:p.rides.size,aSpeed:p.aSpeed/w,bSpeed:p.bSpeed/w,aVam:band?p.aVam/w:null,bVam:band?p.bVam/w:null,aHr:p.aHr/w,bHr:p.bHr/w,winSpeedA:days.filter(d=>d.ds>0).length/days.length,winSpeedB:days.filter(d=>d.ds<0).length/days.length,winVamA:days.filter(d=>d.dv>0).length/days.length,winVamB:days.filter(d=>d.dv<0).length/days.length,eligible:w>=policy.matchedSeconds&&days.length>=policy.days};}).sort((x,y)=>x.a-y.a||x.b-y.b);
 const eligible=rawRows.filter(r=>r.eligible),pairMap=new Map(comparisons.map(p=>[`${p.a}:${p.b}`,p]));
 function candidate(metric){if(eligible.length<2||(!band&&metric==='Vam'))return null;for(const r of eligible){let weakest=Infinity,days=Infinity,seconds=Infinity;const rivals=eligible.filter(x=>x.rpm!==r.rpm);if(rivals.every(x=>{const a=Math.min(r.rpm,x.rpm),b=Math.max(r.rpm,x.rpm),p=pairMap.get(`${a}:${b}`);if(!p?.eligible)return false;const first=r.rpm===a,own=p[(first?'a':'b')+metric],other=p[(first?'b':'a')+metric],agreement=p['win'+metric+(first?'A':'B')];if(!(other>0)||!(own>0))return false;const delta=own/other-1;weakest=Math.min(weakest,delta);days=Math.min(days,p.days);seconds=Math.min(seconds,p.seconds);return delta>=policy.margin&&agreement>=policy.agreement;}))return {rpm:r.rpm,rivals:rivals.length,weakest,days,seconds};}return null;}
 return {raw:rawRows,pairs:comparisons,speed:candidate('Speed'),vam:candidate('Vam')};
}
