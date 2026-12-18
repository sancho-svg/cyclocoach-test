// R21O scanner bridge, test fixtures only. No actual provider transport.
import {parsePage} from './semaine.mjs';
import {plan,accept} from './sync-window.mjs';
const DAY=86400000;
const shift=(s,n)=>new Date(Date.parse(s)+n*DAY).toISOString().slice(0,10);
export async function scanFixture(state,now,online,send){
 const range=plan(state,now,online);
 if(range.status!=='SCAN')return {status:range.status,state,calls:0};
 let calls=0;
 const rows=new Map();
 try{
  async function visit(first,last){
   if(++calls>13)throw Error('LIMIT');
   const response=await send({startDate:first.replaceAll('-',''),endDate:last.replaceAll('-',''),limit:20,sportTypeCodes:[200,201]});
   const result=parsePage(response,first,last,now);
   if(result===null){
    if(first===last)throw Error('LIMIT');
    const mid=shift(first,Math.floor((Date.parse(last)-Date.parse(first))/(2*DAY)));
    await visit(first,mid);await visit(shift(mid,1),last);return;
   }
   for(const row of result){
    if(rows.has(row.id)&&JSON.stringify(rows.get(row.id))!==JSON.stringify(row))throw Error('IDENTITY');
    rows.set(row.id,row);
   }
  }
  await visit(range.first,range.last);
  const a=accept(state,range,{status:'COMPLETE',rows:[...rows.values()]},now);
  return {...a,calls};
 }catch{return {status:'SCAN_INCOMPLETE',state,calls}}
}
