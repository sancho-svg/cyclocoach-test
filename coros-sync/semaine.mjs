// One explicit seven-day window. No requests for FITs, summary or daily health data.
const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'});
const day=ms=>calendar.format(ms);
const shift=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export const week=ms=>({first:shift(day(ms),-6),last:day(ms)});
const compact=s=>s.replaceAll('-','');
const check=(v,code='FORMAT-LISTE')=>{if(!v)throw Error(code)};
const known=new Set(['FORMAT-LISTE','LIMITE','DATE-HEURE','LISTE-REFUSEE','INCOMPLET','IDENTITE','PERIODE','INTERRUPTION']);
const limit=20;
export function parsePage(result,first,last,now){
 check(result&&!result.isError,'LISTE-REFUSEE');
 check(Array.isArray(result.content)&&result.content.length===1&&result.content[0]?.type==='text');
 let text=result.content[0].text;check(typeof text==='string'&&text.length<=65536);
 if(text.trim().startsWith('"')){try{text=JSON.parse(text)}catch{check(false)}}
 check(typeof text==='string');
 text=text.trim().replaceAll('\r','');
 if(result.nextCursor||result.hasMore===true)return null;
 const totals=[...text.matchAll(/\((\d+) records?\)/gi)];
 const no=/^No (?:sport |workout )?records(?: found)?(?:\b|$)/i.test(text);
 if(no&&!totals.length&&!/LabelId|Timestamp=|^\s*\d+\./im.test(text))return [];
 check(totals.length===1);
 const count=Number(totals[0][1]);
 if(count>=limit||/\b(?:truncated|more results|next page)\b/i.test(text))return null;
 const entries=text.split(/^[ \t]*\d+\.[ \t]+/m);
 check(entries.length===count+1&&!/LabelId|Timestamp=/i.test(entries.shift()));
 return entries.map(block=>{
  const label=[...block.matchAll(/^[ \t]*LabelId:[ \t]*(\d{1,32})[ \t]*\|[ \t]*SportType:[ \t]*(200|201)[ \t]*$/gmi)];
  check(label.length===1&&block.match(/LabelId:/gi)?.length===1&&block.match(/SportType:/gi)?.length===1);
  const id=label[0][1],sport=Number(label[0][2]);
  const times=[...block.matchAll(/startTimestamp=(\d{10})[ \t]*\|[ \t]*endTimestamp=(\d{10}|0)\b/g)];
  check(times.length===1&&block.match(/startTimestamp=/g)?.length===1&&block.match(/endTimestamp=/g)?.length===1,'INCOMPLET');
  const start=Number(times[0][1])*1000,end=Number(times[0][2])*1000;
  check(day(start)>=first&&day(start)<=last,'DATE-HEURE');
  const pending=!end||end>now||start>now||/\b(?:in progress|ongoing)\b/i.test(block);
  check(pending||end>start,'DATE-HEURE');
  return {id,sport,start,end,pending};
 });
}
export async function scan(range,send,now=Date.now()){
 try{
  check(range&&range.last===week(now).last&&range.first===week(now).first,'PERIODE');
  const rows=new Map();let calls=0;
  async function visit(first,last){
   check(++calls<=13,'LIMITE');
   const r=await send({startDate:compact(first),endDate:compact(last),limit,sportTypeCodes:[200,201]});
   const items=parsePage(r,first,last,now);
   if(items===null){
    check(first!==last,'LIMITE');
    const mid=shift(first,Math.floor((Date.parse(last)-Date.parse(first))/172800000));
    await visit(first,mid);await visit(shift(mid,1),last);return;
   }
   for(const item of items){
    const previous=rows.get(item.id);
    check(!previous||JSON.stringify(previous)===JSON.stringify(item),'IDENTITE');
    rows.set(item.id,item);
   }
  }
  await visit(range.first,range.last);
  const sorted=[...rows.values()].sort((a,b)=>a.start-b.start);
  const completed=sorted.filter(x=>!x.pending);
  return {status:'LISTE-OK',batch:{completed,pending:sorted.length-completed.length,calls}};
 }catch(e){return {status:known.has(e?.message)?e.message:'INTERRUPTION'}}
}
export function interval(a){
 let k;try{k=JSON.parse(a.reviewKey)}catch{check(false,'INDEX')}
 check(Array.isArray(k)&&k.length===7&&Number.isSafeInteger(k[0])&&k[0]>0&&Number.isSafeInteger(k[1])&&k[1]>0&&k[4]===2&&k[6]===a.kind&&['road','indoor','virtual'].includes(a.kind),'INDEX');
 const start=(631065600+k[0])*1000;
 return {start,end:start+k[1],sport:a.kind==='road'?200:a.kind==='indoor'?201:null};
}
export function preview(batch,manifest){
 const rows=batch.completed;
 const summary={road:rows.filter(r=>r.sport===200).length,indoor:rows.filter(r=>r.sport===201).length,pending:batch.pending};
 if(!manifest)return {...summary,index:false};
 check(manifest.schema==='R8F-private-manifest-v1'&&Array.isArray(manifest.activities)&&manifest.activities.length>0,'INDEX');
 const local=manifest.activities.map(interval);
 const overlap=(a,b)=>a.start<b.end&&b.start<a.end;
 let probablyPresent=0,toCheck=0,unmatched=0;
 for(const r of rows){
  const hits=local.filter(x=>overlap(x,r));
  if(rows.some(y=>y!==r&&overlap(y,r)))toCheck++;
  else if(!hits.length)unmatched++;
  else if(hits.length===1&&hits[0].sport===r.sport&&hits[0].start===r.start&&Math.abs(hits[0].end-r.end)<=1500)probablyPresent++;
  else toCheck++;
 }
 return {...summary,index:true,probablyPresent,unmatched,toCheck};
}
