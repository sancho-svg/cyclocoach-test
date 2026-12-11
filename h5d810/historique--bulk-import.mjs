// Sequential local import; committed files survive interruption.
export async function importBatch(files,{existing,analyze,save,hash,similar=()=>false,pair=()=>false,stopped=()=>false,progress=()=>{}}){
 const list=Array.from(files), known=existing.map(({id,report})=>({id,report})), result={total:list.length,processed:0,added:0,duplicates:0,pairs:0,recovered:0,estimated:0,missing:0,candidates:[],skipped:0,errors:[]};
 for(const f of list){if(stopped())break;
 try{if(!/\.fit$/i.test(f.name)){result.skipped++;}else{const b=await f.arrayBuffer(),id=await hash(b);if(known.some(x=>x.id===id)){result.duplicates++;}else{const report=analyze(b);const row={id,report};const matches=known.flatMap(x=>{const p=pair(x,row);return p?[{existingId:x.id,newId:id,kind:'indoor-pair',details:p}]:similar(x,row)?[{existingId:x.id,newId:id,kind:'similar'}]:[]});await save(b,report);result.candidates.push(...matches);if(matches.some(x=>x.kind==='indoor-pair'))result.pairs++;known.push(row);result.added++;const d=report.summary??{};if(d.estimated)result.estimated++;else if(['laps','records'].includes(d.source))result.recovered++;if(d.km==null)result.missing++;}}}catch(e){result.errors.push({name:f.name,message:String(e.message??e)});}
 result.processed++;progress(result);await new Promise(r=>setTimeout(r,0));
 }return result;
}
export async function fitHash(buffer){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),x=>x.toString(16).padStart(2,'0')).join('');}
