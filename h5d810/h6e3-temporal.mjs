// H6-E3 — calendar windows and descriptive comparisons; read-only.
import {summarize,labels} from './h6e-lab.mjs';
import {rank,assess} from './h6e2-ranking.mjs';
const dayMs=86400000;
export function splitPeriods(rows){
 const last=rows.reduce((m,r)=>r.day>m?r.day:m,'');
 const start=last?new Date(Date.parse(last+'T00:00:00Z')-89*dayMs).toISOString().slice(0,10):null;
 const recent=start?rows.filter(r=>r.day>=start&&r.day<=last):[];
 const older=start?rows.filter(r=>r.day<start):[];
 return {all:rows,recent,older,start,last:last||null};
}
export function temporal(rows,range=[35,220]){
 const p=splitPeriods(rows);
 const windows=['all','recent','older'].map(key=>({key,count:p[key].length,bands:labels.map((_,i)=>summarize(p[key],i,...range))}));
 return {start:p.start,last:p.last,windows};
}
export function temporalPair(t,band,a,b){
 if(!t||a===b||!Number.isFinite(a)||!Number.isFinite(b))return [];
 const low=Math.min(a,b),high=Math.max(a,b);
 return t.windows.map(w=>{const p=w.bands[band].pairs.find(q=>q.a===low&&q.b===high);const reverse=a!==low;
 const metric=k=>{const s=assess(p,k),av=p?.[(reverse?'b':'a')+k],bv=p?.[(reverse?'a':'b')+k];return {kind:s.kind,winner:s.winner,agreement:s.agreement,delta:Number.isFinite(av)&&av>0&&Number.isFinite(bv)?bv/av-1:null,a:av??null,b:bv??null};};
 return {key:w.key,seconds:p?.seconds??0,days:p?.days??0,rides:p?.rides??0,eligible:p?.eligible??false,speed:metric('Speed'),vam:band?metric('Vam'):null,aHr:p?.[reverse?'bHr':'aHr']??null,bHr:p?.[reverse?'aHr':'bHr']??null};});
}
export function coverage(result,metric){return rank(result,metric);}
