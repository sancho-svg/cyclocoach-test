import {recommend} from './coach.mjs';
export function schedule(reports,availability,{now,profile,fatigue=null,pain=false,goal='endurance'}={}){
 const t=Date.parse(now);if(!Number.isFinite(t))throw Error('Date invalide');
 const today=now.slice(0,10);let previous=false;
 return Object.entries(availability).sort(([a],[b])=>a.localeCompare(b)).map(([date,minutes])=>{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isInteger(minutes)||minutes<0||minutes>600)throw Error('Disponibilité invalide');
 const done=reports.filter(r=>r.date?.slice(0,10)===date);
 if(done.length){previous=true;return {date,minutes,state:'réalisé',km:done.reduce((s,r)=>s+r.summary.km,0)};}
 if(date<today)return {date,minutes,state:'passé sans sortie importée'};
 const p=recommend(reports,{now:date===today?now:date+'T12:00:00Z',minutes:previous?0:minutes,profile,fatigue,pain,goal});
 previous=p.A.minutes>0;return {date,minutes,state:'prévision',plan:p};
 });
}
