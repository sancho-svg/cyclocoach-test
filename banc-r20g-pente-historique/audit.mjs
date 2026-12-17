import fs from 'node:fs';
import {readFIT,records} from '../fit.mjs';
import {PastGrade,referenceWindows} from './history.mjs';
import {bandOf} from '../terrain-guide-g9/range.mjs';
const paths=process.argv.slice(2);
if(paths.length<3||paths.length>12)throw Error('audit.mjs target.fit earlier1.fit earlier2.fit [...]');
let total=0;
const [current,...past]=paths.map(path=>{
 const stat=fs.statSync(path);
 if(!stat.isFile()||stat.size>8*1024**2||(total+=stat.size)>32*1024**2)throw Error('size-limit');
 const b=fs.readFileSync(path),rows=records(readFIT(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)));
 if(!rows.length||rows.length>100000)throw Error('record-limit');
 return rows;
});
const estimator=new PastGrade(past,current[0].time);
const reasons={},pred=current.map(({lat,lon,time,distance})=>{
 const out=estimator.observe({lat,lon,time,distance},time,{fitReplay:true});
 if(out.qualified||out.target!==null||out.navigationAuthorized||out.voiceAllowed||out.productionApproved)throw Error('promotion');
 reasons[out.reason]=(reasons[out.reason]??0)+1;return out;
});
const ref=referenceWindows(current);
const pairs=pred.flatMap((p,i)=>Number.isFinite(p.grade40)&&ref[i]?[{p,r:ref[i],d:current[i].distance}]:[]);
function metric(xs,key){
 const errors=xs.map(({p,r})=>Math.abs(p[key]-r[key])).sort((a,b)=>a-b),n=errors.length;
 return {n,sameBand:xs.filter(({p,r})=>bandOf(p[key])===bandOf(r[key])).length,median:n?(errors[(n-1)>>1]+errors[n>>1])/2:null,p90:n?errors[Math.ceil(n*.9)-1]:null,over2:errors.filter(e=>e>2).length};
}
let last=-Infinity;const spaced=pairs.filter(({d})=>{if(d-last<100)return false;last=d;return true});
console.log(JSON.stringify({records:current.length,past:past.length,reasons,comparable:ref.filter(Boolean).length,short:metric(pairs,'grade40'),long:metric(pairs,'grade100'),spacedShort:metric(spaced,'grade40'),spacedLong:metric(spaced,'grade100'),qualified:false,target:null,productionApproved:false},null,2));
