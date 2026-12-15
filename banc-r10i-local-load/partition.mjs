import {localDay} from '../banc-r10h-local-calendar/local.mjs';
// R8M: retrospective heart-rate exposure; no readiness score or prescription.
const modes=['strict','provisional-interior','conditional-candidate','declared-only'];
const kinds=['road','indoor','virtual'];
export const zones=['belowRest','under50','50to60','60to70','70to80','80to90','90to100','aboveMax'];
const check=(x,m)=>{if(!x)throw Error(m)};
const int=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
export function validateProfile(p){check(p&&[p.rest,p.threshold,p.max].every(x=>int(x,35,220))&&p.rest<p.threshold&&p.threshold<=p.max,'Profil cardiaque historique absent ou invalide');return {rest:p.rest,threshold:p.threshold,max:p.max};}
export function zone(a,b,p){
 if(!int(a,35,220)||!int(b,35,220))return null;
 const sum=a+b,base=2*p.rest,span=2*(p.max-p.rest),n=sum-base;
 if(n<0)return 'belowRest';if(n>span)return 'aboveMax';
 for(const [limit,k] of [[50,'under50'],[60,'50to60'],[70,'60to70'],[80,'70to80'],[90,'80to90']])if(n*100<span*limit)return k;
 return '90to100';
}
const blank=()=>({reserveNumerator:0,inRangeSeconds:0,files:0,filesWithHeart:0,declaredTimerMs:0,observedSeconds:0,heartSeconds:0,atOrAboveThresholdSeconds:0,zoneSeconds:Object.fromEntries(zones.map(z=>[z,0]))});
const matrix=()=>Object.fromEntries(kinds.map(k=>[k,Object.fromEntries(modes.map(m=>[m,blank()]))]));
export const createLoad=()=>({seen:new Set(),entries:[],profile:null});
export function partitionHeart(messages,gate,ordered,p,{active=()=>true}={}){
 validateProfile(p);check(modes.includes(gate.mode)&&Array.isArray(gate.windows),'Mode inconnu');
 const s=messages.filter(x=>x.global===18);check(s.length===1,'Session unique requise');
 const f=s[0].fields,start=f[2],elapsed=f[7],timer=f[8];check(int(start,0,0x7fffffff)&&int(elapsed,1000,86400000)&&int(timer,1,elapsed),'Durée invalide');
 let prev=start,windowSeconds=0;for(const w of gate.windows){check(w.length===2&&int(w[0],start,start+elapsed/1000)&&int(w[1],w[0]+1,start+elapsed/1000)&&w[0]>=prev,'Fenêtre incohérente');prev=w[1];windowSeconds+=w[1]-w[0];}check(windowSeconds*1000<=timer&&(gate.mode!=='declared-only'||windowSeconds===0),'Fenêtres hors durée');
 const parts=new Map(),hours=new Map();
 const part=t=>{const ms=(t+631065600)*1000,h=Math.floor(ms/3600000);let date=hours.get(h);if(!date){date=localDay(h*3600000);hours.set(h,date)}let p=parts.get(date);if(!p){p={date,observedSeconds:0,heartSeconds:0,inRangeSeconds:0,reserveNumerator:0};parts.set(date,p)}return p};
 const day=Math.floor((start+631065600)/86400),r=blank();r.files=1;r.declaredTimerMs=timer;check(active(),'Interruption');
 if(!ordered||!gate.windows.length)return {day,result:r,parts:[...parts.values()]};
 const rows=messages.filter(x=>x.global===20).map(x=>x.fields),counts=new Map();
 let last=-Infinity;for(const a of rows){let t=a[253];if(!Number.isInteger(t))continue;if(t<last)return {day,result:r,parts:[...parts.values()]};last=t;counts.set(t,(counts.get(t)??0)+1);}
 let wi=0;
 for(let i=0;i<rows.length-1;i++){
  if(i%4096===0)check(active(),'Interruption');
  const a=rows[i],b=rows[i+1],t=a[253],u=b[253];if(!Number.isSafeInteger(t)||u-t!==1||counts.get(t)!==1||counts.get(u)!==1)continue;
  while(wi<gate.windows.length&&gate.windows[wi][1]<=t)wi++;
  const w=gate.windows[wi];if(!w||t<w[0]||u>w[1])continue;
  const bkt=part(t);r.observedSeconds++;bkt.observedSeconds++;
  const z=zone(a[3],b[3],p);if(z===null)continue;r.heartSeconds++;bkt.heartSeconds++;r.zoneSeconds[z]++;
  if(z!=='belowRest'&&z!=='aboveMax'){r.inRangeSeconds++;bkt.inRangeSeconds++;r.reserveNumerator+=a[3]+b[3]-2*p.rest;bkt.reserveNumerator+=a[3]+b[3]-2*p.rest;}
  if(a[3]+b[3]>=2*p.threshold)r.atOrAboveThresholdSeconds++;
 }
 r.filesWithHeart=r.heartSeconds>0?1:0;check(active(),'Interruption');
 check(r.observedSeconds<=windowSeconds&&r.heartSeconds<=r.observedSeconds&&Object.values(r.zoneSeconds).reduce((a,b)=>a+b,0)===r.heartSeconds,'Durée cardiaque incohérente');return {day,result:r,parts:[...parts.values()]};
}

function verifyPartition(partition,reference,p){
 const ck=(v,m)=>{if(!v)throw Error(m)},keys=['observedSeconds','heartSeconds','inRangeSeconds','reserveNumerator'],span=2*(p.max-p.rest),seen=new Set();
 ck(partition.day===reference.day&&JSON.stringify(partition.result)===JSON.stringify(reference.result)&&Array.isArray(partition.parts),'Divergence avec R8N');
 for(const a of partition.parts){ck(typeof a.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(a.date)&&new Date(a.date+'T00:00:00Z').toISOString().slice(0,10)===a.date&&!seen.has(a.date)&&keys.every(k=>Number.isSafeInteger(a[k])&&a[k]>=0)&&a.observedSeconds>0&&a.inRangeSeconds<=a.heartSeconds&&a.heartSeconds<=a.observedSeconds&&a.reserveNumerator<=span*a.inRangeSeconds,'Partition invalide');seen.add(a.date)}
 for(const k of keys)ck(partition.parts.reduce((s,x)=>s+x[k],0)===reference.result[k],'Somme locale divergente');
 return true;
}
function summarizeLocal(entries,inventory,profile){
 const ck=(v,m)=>{if(!v)throw Error(m)},keys=['observedSeconds','heartSeconds','inRangeSeconds','reserveNumerator'],span=2*(profile.max-profile.rest);
 ck(Number.isSafeInteger(span)&&span>0&&entries.length===inventory.activities&&inventory.zone==='Europe/Paris'&&inventory.rows.length===43,'Inventaire divergent');
 const days=new Map(inventory.rows.map(r=>[r.date,{...r,groups:{}}])),ids=new Set();
 for(const e of entries){ck(typeof e.id==='string'&&!ids.has(e.id)&&['road','indoor','virtual'].includes(e.kind)&&['strict','provisional-interior','conditional-candidate','declared-only'].includes(e.mode),'Provenance divergente');ids.add(e.id);verifyPartition(e.partition,e.reference,profile);
  for(const a of e.partition.parts){const d=days.get(a.date);if(!d){ck(a.date<inventory.rows[0].date,'Jour futur');continue}ck(d.overlaps>0,'Mesure hors inventaire');const key=e.kind+'/'+e.mode,g=d.groups[key]??={observedSeconds:0,heartSeconds:0,inRangeSeconds:0,reserveNumerator:0};for(const k of keys){g[k]+=a[k];ck(Number.isSafeInteger(g[k]),'Somme invalide')}}
 }
 return {rows:[...days.values()].map(d=>({...d,groups:Object.fromEntries(Object.entries(d.groups).map(([k,a])=>[k,{...a,equivalentMinutes:a.inRangeSeconds?a.reserveNumerator/span/60:null}]))})),activities:entries.length,zone:inventory.zone,observedOnly:true,coveragePerDayKnown:false,confirmedDays:0,fitnessEstimated:false,fatigueEstimated:false,recoveryEstimated:false,activePrescription:false};
}
export {verifyPartition,summarizeLocal};
