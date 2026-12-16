 export const now=Date.parse('2026-12-16T12:00:00Z'),end=Date.parse('2026-12-16T00:00:00Z'),DAY=86400000,feel={fatigue:'low',legs:'fresh',sleep:'good',stress:'low',health:'usual'};
 export function fixture(load=i=>20,missing=[],width=0,strictWidth=width,todayRecorded=0){
 const rows=Array.from({length:43},(_,i)=>{const closed=i<42&&!missing.includes(i),v=load(i);return {date:new Date(end+(i-42)*DAY).toISOString().slice(0,10),status:i===42?'today-open':!closed?'unknown':v?'confirmed-bounded':'confirmed-no-cycling',closed,recordedSessions:i===42?todayRecorded:v?1:0,lower:closed?v:null,upper:closed?v+(v?width:0):null,strictLower:closed?Math.max(0,v-(v?strictWidth:0)):null,strictUpper:closed?v+(v?strictWidth:0):null}});
 const periods=Object.fromEntries([['recent',7,0],['medium',28,0],['long',42,0],['previous35',35,7]].map(([k,n,o])=>{const s=rows.slice(42-o-n,42-o),confirmedDays=s.filter(r=>r.closed).length,mean=x=>confirmedDays===n?s.reduce((a,r)=>a+r[x],0)/n:null;return [k,{days:n,confirmedDays,recordedDays:s.filter(r=>r.recordedSessions).length,meanLower:mean('lower'),meanUpper:mean('upper'),recordedLower:0,recordedUpper:10000}]}));
 const a=periods.recent,b=periods.previous35,lo=a.meanLower===null||b.meanUpper===null?null:a.meanLower-b.meanUpper,hi=a.meanUpper===null||b.meanLower===null?null:a.meanUpper-b.meanLower;
 const dir=lo===null?'unknown':lo>1e-8?'higher':hi< -1e-8?'lower':Math.abs(lo)<1e-8&&Math.abs(hi)<1e-8?'equal':'overlap';
 return {schema:'R10N-local-trends-v1',zone:'Europe/Paris',modelConditional:true,cyclingOnly:true,imputed:false,activePrescription:false,confirmedDays:rows.filter(r=>r.closed).length,rows,periods,comparison35:{direction:dir,differenceLower:lo,differenceUpper:hi}};
 }

export {feel};
