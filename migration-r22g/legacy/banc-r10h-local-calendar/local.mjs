function localDay(ms){
 if(!Number.isSafeInteger(ms)||!Number.isFinite(new Date(ms).getTime()))throw Error('Horodatage invalide');
 const f=new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris',calendar:'gregory',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit'});
 const p=Object.fromEntries(f.formatToParts(new Date(ms)).map(x=>[x.type,x.value]));
 const s=p.year+'-'+p.month+'-'+p.day;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||new Date(s+'T00:00:00Z').toISOString().slice(0,10)!==s)throw Error('Date locale invalide');
 return s;
}
function localInventory(catalog,now){
 const ck=(v,m)=>{if(!v)throw Error(m)},hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
 const asOf=localDay(now),end=Date.parse(asOf+'T00:00:00Z')/86400000,epoch=631065600000;
 ck(Array.isArray(catalog?.source)&&catalog.source.length===3&&catalog.source.every(hex)&&catalog.manifest?.schema==='R8F-private-manifest-v1'&&Array.isArray(catalog.manifest.activities)&&catalog.manifest.activities.length<=10000,'Catalogue invalide');
 const ids=new Set(),rows=Array.from({length:43},(_,i)=>({date:new Date((end-42+i)*86400000).toISOString().slice(0,10),starts:0,overlaps:0,crossMidnight:0}));
 let shifted=0,cross=0,older=0;
 for(const a of catalog.manifest.activities){
  ck(a?.primary&&hex(a.primary.id)&&!ids.has(a.primary.id)&&['coros','cyclocoach'].includes(a.primary.source)&&['road','indoor','virtual'].includes(a.kind),'Activité invalide');ids.add(a.primary.id);
  const k=JSON.parse(a.reviewKey);ck(Array.isArray(k)&&k.length===7&&Number.isSafeInteger(k[0])&&k[0]>=0&&k[0]<=0x7fffffff&&Number.isSafeInteger(k[1])&&k[1]>=1000&&k[1]<=86400000&&k[6]===a.kind,'Intervalle invalide');
  const start=epoch+k[0]*1000,stop=start+k[1];ck(start<=now&&stop<=now,'Séance future ou non terminée');
  const s=localDay(start),e=localDay(stop-1),first=Date.parse(s+'T00:00:00Z')/86400000,last=Date.parse(e+'T00:00:00Z')/86400000;
  ck(first<=last&&last<=end&&last-first<=2,'Intervalle local invalide');
  if(s!==new Date(start).toISOString().slice(0,10))shifted++;
  if(first!==last)cross++;
  if(first<end-42)older++;
  for(let n=Math.max(first,end-42);n<=last;n++){const r=rows[n-(end-42)];r.overlaps++;if(n===first)r.starts++;if(first!==last)r.crossMidnight++;}
 }
 return {schema:'R10H-local-inventory-v1',zone:'Europe/Paris',asOf,activities:ids.size,shiftedStarts:shifted,crossMidnightActivities:cross,startsBeforeWindow:older,rows:rows.map((r,i)=>({...r,status:i===42?'today-open':r.overlaps?'recorded-unconfirmed':'unknown',dayClosed:false,chargeAllocated:false})),confirmedDays:0,chargeAllocated:false,fitnessEstimated:false,activePrescription:false};
}
export {localDay,localInventory};
