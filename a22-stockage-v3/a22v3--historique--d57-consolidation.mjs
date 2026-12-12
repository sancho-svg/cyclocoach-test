import {indoorPair} from './a22v3--historique--d57-dedup.mjs';
export function consolidate(a,b,link){
 if(!link||!link.reason?.trim()||!a.id||!b.id||a.id===b.id||!([link.a,link.b].includes(a.id)&&[link.a,link.b].includes(b.id))||!indoorPair(a,b))throw Error('Rapprochement confirmé et admissible requis');
 const indoor=a.report.activity.type==='indoor'?a:b, virtual=indoor===a?b:a;
 const result={type:'virtual',originalIds:[indoor.id,virtual.id],metrics:{},charge:null};
 const valid=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
 function choose(key,order,min,max,field=key){for(const row of order){const s=row.report.summary,v=s[field];if(!valid(v,min,max))continue;result.metrics[key]={value:v,sourceId:row.id,sourceType:row.report.activity.type,quality:'summary',distanceSource:field==='km'?s.source??null:undefined};return;}result.metrics[key]={value:null,sourceId:null,quality:'missing'};}
 const iv=[indoor,virtual],vi=[virtual,indoor];
 choose('km',vi,0.001,1000);choose('seconds',iv,300,86400);choose('speed',vi,0.001,150);choose('virtualGain',[virtual],0,30000,'gain');choose('hr',iv,35,220);choose('maxHr',iv,35,220);choose('cadence',iv,1,200);choose('power',iv,0,2500);return result;
}
