import {crc16,runIsolatedTests} from './h6g2-import.mjs';
// Fully synthetic, minimal standard FIT, no personal data or GPS.
export function fixture(name,start,{sport=2,cadence=90}={}){
 const bytes=[];const def=(id,g,fields)=>{bytes.push(64|id,0,0,g&255,g>>8,fields.length);for(const [n,s,t] of fields)bytes.push(n,s,t);};
 const rec=(id,fields,values)=>{bytes.push(id);for(let i=0;i<fields.length;i++){let n=values[i];for(let j=0;j<fields[i][1];j++)bytes.push((n>>>(8*j))&255);}};
 const rf=[[253,4,134],[2,2,132],[3,1,2],[4,1,2],[5,4,134],[6,2,132]];
 def(0,20,rf);for(let i=0;i<=60;i++)rec(0,rf,[start+i,3000,130,cadence,i*600,6000]);
 const sf=[[2,4,134],[5,1,0],[6,1,0],[7,4,134],[8,4,134],[9,4,134],[14,2,132],[16,1,2],[17,1,2],[18,1,2],[22,2,132]];
 def(1,18,sf);rec(1,sf,[start,sport,7,60000,60000,36000,6000,130,135,cadence,0]);
 const a=new Uint8Array(14+bytes.length+2),v=new DataView(a.buffer);a[0]=14;a[1]=16;v.setUint16(2,100,true);v.setUint32(4,bytes.length,true);a.set([46,70,73,84],8);v.setUint16(12,crc16(a.subarray(0,12)),true);a.set(bytes,14);v.setUint16(a.length-2,crc16(a.subarray(0,-2)),true);return new File([a],name);
}
export async function run(){const start=1000000000;const a=fixture('fictif-a.fit',start),b=fixture('fictif-b.fit',start+3600),c=fixture('fictif-c.fit',start+7200),near=fixture('fictif-chevauchement.fit',start+30,{cadence:91}),nonCycling=fixture('fictif-course.fit',start+10800,{sport:1});const bytes=new Uint8Array(await c.arrayBuffer());bytes[30]^=1;const bad=new File([bytes],'fictif-corrompu.fit'),truncated=new File([bytes.slice(0,-4)],'fictif-tronque.fit');return runIsolatedTests({a,b,c,near,bad,truncated,nonCycling});}
