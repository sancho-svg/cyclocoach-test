export const activityType=r=>['road','indoor','virtual'].includes(r.activity?.type)?r.activity.type:'unknown';
export const roadOnly=rows=>rows.filter(r=>activityType(r)==='road');
export const indoorOnly=rows=>rows.filter(r=>['indoor','virtual'].includes(activityType(r)));
export const activityLabel=r=>({road:'Route',indoor:'Home-trainer',virtual:'Home-trainer virtuel',unknown:'À confirmer'})[activityType(r)];
export function scopedTotals(rows){return ['road','indoor','unknown'].map(type=>{const a=type==='road'?roadOnly(rows):type==='indoor'?indoorOnly(rows):rows.filter(r=>activityType(r)==='unknown');const km=a.map(r=>r.summary?.km).filter(x=>Number.isFinite(x)&&x>=0);return {type,count:a.length,km:km.length?km.reduce((s,x)=>s+x,0):null,missing:a.length-km.length};});}
