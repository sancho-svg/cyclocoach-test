// R21O: local pure planning. No account, credentials, I/O or FIT insertion.
// A completed scan and a completed import are different facts.
const formatter=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'});
const day=ms=>formatter.format(ms);
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(Date.parse(s)).toISOString().slice(0,10)===s;
const shift=(s,n)=>new Date(Date.parse(s)+n*86400000).toISOString().slice(0,10);
const validTime=n=>Number.isSafeInteger(n)&&n>=0&&n<=253402214399999;
const id=x=>typeof x==='string'&&/^\d{1,32}$/.test(x);
const phases=['pending','check','verified','review'];
const validRow=r=>r&&Object.keys(r).sort().join()==='end,id,pending,sport,start'&&id(r.id)&&[200,201].includes(r.sport)&&validTime(r.start)&&validTime(r.end)&&typeof r.pending==='boolean'&&(r.pending||r.end>r.start);
const same=(a,b)=>a.id===b.id&&a.sport===b.sport&&a.start===b.start&&a.end===b.end&&a.pending===b.pending;
export const validState=s=>s&&Object.keys(s).sort().join()==='covered,queue,schema'&&s.schema==='R21O-window-v1'&&(s.covered===null||date(s.covered))&&Array.isArray(s.queue)&&s.queue.length<=10000&&new Set(s.queue.map(x=>x?.row?.id)).size===s.queue.length&&s.queue.every(x=>x&&Object.keys(x).sort().join()==='phase,row'&&validRow(x.row)&&phases.includes(x.phase)&&((x.phase==='pending')===x.row.pending||x.phase==='review'));
export const initialWindow=()=>({schema:'R21O-window-v1',covered:null,queue:[]});
export function plan(s,now,online){
 if(!validState(s)||!validTime(now))return {status:'REVIEW'};
 if(!online)return {status:'LOCAL_ONLY'};
 const today=day(now);
 if(s.covered>today)return {status:'CHECK_CLOCK'};
 // Two days of overlap on subsequent scans. Seven calendar days maximum.
 const first=s.covered===null?shift(today,-6):shift(s.covered,-1);
 const last=[shift(first,6),today].sort()[0];
 return {status:'SCAN',first,last};
}
export function accept(s,range,scan,now){
 try{
 const p=plan(s,now,true);
 if(p.status!=='SCAN'||range?.first!==p.first||range?.last!==p.last||scan?.status!=='COMPLETE'||!Array.isArray(scan.rows)||scan.rows.length>140)return {status:'REVIEW',state:s};
 const entries=new Map(s.queue.map(x=>[x.row.id,x]));
 const seen=new Map();
 for(const r of scan.rows){
  if(!validRow(r)||day(r.start)<p.first||day(r.start)>p.last||(!r.pending&&(r.end>now||r.start>now)))return {status:'REVIEW',state:s};
  const duplicate=seen.get(r.id);
  if(duplicate&&!same(r,duplicate))return {status:'REVIEW',state:s};
  seen.set(r.id,r);
  const former=entries.get(r.id);
  if(!former)entries.set(r.id,{row:{...r},phase:r.pending?'pending':'check'});
  else if(!same(former.row,r)){
   const completion=former.phase==='pending'&&former.row.sport===r.sport&&former.row.start===r.start&&!r.pending;
   entries.set(r.id,{row:{...r},phase:completion?'check':'review'});
  }
 }
 // Disappearance from a fully scanned date is not a deletion instruction.
 for(const [key,entry] of entries){
  if(day(entry.row.start)>=p.first&&day(entry.row.start)<=p.last&&!seen.has(key))entries.set(key,{...entry,phase:'review'});
 }
 const queue=[...entries.values()].sort((a,b)=>a.row.start-b.row.start||a.row.id.localeCompare(b.row.id));
 const next={...s,covered:s.covered&&s.covered>p.last?s.covered:p.last,queue};
 return validState(next)?{status:'ACCEPTED',state:next}:{status:'REVIEW',state:s};
 }catch{return {status:'REVIEW',state:s}}
}
// Only a separately verified local original and readback may acknowledge a row.
// Evidence is supplied by the future transactional importer, not inferred here.
export function acknowledge(s,expected,evidence){
 if(!validState(s)||!validRow(expected)||!evidence||evidence.fitCRC!==true||evidence.sha256Verified!==true||evidence.originalReadback!==true||evidence.identityVerified!==true)return {status:'REVIEW',state:s};
 const entry=s.queue.find(x=>x.row.id===expected.id);
 if(!entry||entry.phase!=='check'||!same(entry.row,expected))return {status:'REVIEW',state:s};
 return {status:'VERIFIED',state:{...s,queue:s.queue.map(x=>x===entry?{...x,phase:'verified'}:x)}};
}
