// Descriptive scenario, not a prediction of race performance.
export function simulate(reports, distances){
 if(!Array.isArray(distances)||distances.length!==7||distances.some(x=>!Number.isFinite(x)||x<0||x>1000)||!distances.some(x=>x>0))return {error:'Renseigne au moins une distance valide.'};
 const bands=distances.map((km,i)=>{const speeds=reports.map(r=>r.bands?.[i]).filter(b=>b&&b.seconds>=120&&Number.isFinite(b.speed)&&b.speed>0).map(b=>b.speed).sort((a,b)=>a-b);return {km,count:speeds.length,fast:speeds.at(-1),slow:speeds[0]};});
 const missing=bands.flatMap((b,i)=>b.km>0&&b.count<2?[i]:[]);if(missing.length)return {bands,missing};
 return {bands,km:distances.reduce((a,b)=>a+b,0),gainApprox:distances.slice(0,6).reduce((a,b,i)=>a+b*10*[0,1.5,3.5,5.5,7.5,9.5][i],0),openGrade:distances[6]>0,fast:bands.reduce((s,b)=>s+(b.km?60*b.km/b.fast:0),0),slow:bands.reduce((s,b)=>s+(b.km?60*b.km/b.slow:0),0)};
}
