import {interval} from './semaine.mjs?v=21l';
import {readOne} from './sortie.mjs?v=21l';
const overlap=(a,b)=>a.start<b.end&&a.end>b.start;
export function select(batch,catalog,now){
 if(!catalog||catalog.schema!=='R8F-private-manifest-v1'||!catalog.activities?.length)return {status:'INDEX'};
 const local=catalog.activities.map(interval);
 const rows=batch.completed;
 let review=batch.pending>0;
 if(review)return {status:'A-REVOIR'};
 if(new Set(rows.map(r=>r.id)).size!==rows.length)return {status:'A-REVOIR'};
 const eligible=[];
 for(const a of rows){
  if(a.pending||a.end>now||a.start>=a.end||![200,201].includes(a.sport)||
   typeof a.id!=='string'||!/^[0-9]{1,32}$/.test(a.id)||![a.start,a.end].every(Number.isSafeInteger))return {status:'A-REVOIR'};
  if(rows.some(b=>a!==b&&overlap(a,b))){review=true;continue}
  const hits=local.filter(b=>overlap(a,b));
  if(!hits.length)eligible.push(a);
  else if(hits.length!==1||hits[0].sport!==a.sport||a.start!==hits[0].start||Math.abs(a.end-hits[0].end)>1500)review=true;
 }
 if(!eligible.length)return {status:review?'A-REVOIR':'RIEN-A-AJOUTER'};
 return {status:'CANDIDATE',row:eligible.sort((a,b)=>b.start-a.start)[0]};
}
export async function choose(batch){
 return new Promise(resolve=>{
  let worker,timer;
  const done=answer=>{clearTimeout(timer);worker?.terminate();resolve(answer??{status:'INDEX'})};
  try{
   worker=new Worker(new URL('./choix.mjs',import.meta.url),{type:'module'});
   timer=setTimeout(()=>done(),35000);
   worker.onmessage=e=>done(e.data);worker.onerror=()=>done();
   worker.postMessage(batch);
  }catch{done()}
 });
}
export async function downloadMissing(batch,send,pick=choose,now=Date.now()){
 const {status,row}=await pick(batch);
 if(status!=='CANDIDATE')return {status};
 const matches=batch.completed.filter(a=>a.id===row.id);
 if(matches.length!==1||batch.pending||!['sport','start','end'].every(k=>matches[0][k]===row[k])||matches[0].pending)return {status:'A-REVOIR'};
 const ref={labelId:row.id,sportType:row.sport,start:row.start,end:row.end};
 let calls=0;
 return readOne(ref,(name,args)=>{
  const allowed=['queryActivitySummary','downloadActivityFitFiles'];
  if(name!==allowed[calls++]||args.labelId!==ref.labelId||args.sportType!==ref.sportType||calls===2&&args.limit!==1)throw Error('scope');
  return send(name,args);
 },now,true);
}
