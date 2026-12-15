function snapshot(catalog,asOf){
 const ck=(v,m)=>{if(!v)throw Error(m)},hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
 const t=Date.parse(asOf+'T00:00:00Z');ck(typeof asOf==='string'&&Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===asOf,'Date invalide');
 const end=t/86400000,epoch=631065600000;
 ck(catalog?.source?.length===3&&catalog.source.every(hex)&&catalog.manifest?.schema==='R8F-private-manifest-v1'&&Array.isArray(catalog.manifest.activities)&&catalog.manifest.activities.length<=10000,'Catalogue invalide');
 const ids=new Set(),days={};
 for(let i=0;i<43;i++)days[new Date((end-42+i)*86400000).toISOString().slice(0,10)]=[];
 for(const a of catalog.manifest.activities){
  ck(a.primary&&hex(a.primary.id)&&!ids.has(a.primary.id)&&['coros','cyclocoach'].includes(a.primary.source)&&['road','indoor','virtual'].includes(a.kind),'Activité invalide');ids.add(a.primary.id);
  const k=JSON.parse(a.reviewKey);ck(Array.isArray(k)&&k.length===7&&Number.isSafeInteger(k[0])&&k[0]>=0&&k[0]<=0x7fffffff&&Number.isSafeInteger(k[1])&&k[1]>=1000&&k[1]<=86400000&&k[6]===a.kind,'Intervalle invalide');
  const start=epoch+k[0]*1000,stop=start+k[1],first=Math.floor(start/86400000),last=Math.floor((stop-1)/86400000);
  ck(first<=end&&last<=end,'Activité future');
  const token=JSON.stringify([a.primary.source,a.primary.id,a.kind,a.reviewKey,a.alternate??null,a.proof??null]);
  for(let n=Math.max(first,end-42);n<=last;n++){const date=new Date(n*86400000).toISOString().slice(0,10);days[date].push(token)}
 }
 for(const v of Object.values(days))v.sort();
 return {schema:'R10G-day-inventory-v1',source:[...catalog.source],asOf,days,activities:ids.size,basis:'UTC-overlap'};
}
function reconcileProof(ledger,old,current){
 const ck=(v,m)=>{if(!v)throw Error(m)},hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 function validate(s){ck(s?.schema==='R10G-day-inventory-v1'&&s.basis==='UTC-overlap'&&Array.isArray(s.source)&&s.source.length===3&&s.source.every(hex)&&Number.isSafeInteger(s.activities)&&s.activities>=0,'Inventaire invalide');const t=Date.parse(s.asOf+'T00:00:00Z');ck(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s.asOf&&s.days&&Object.keys(s.days).length===43,'Calendrier invalide');for(let i=0;i<43;i++){const k=new Date(t+(i-42)*86400000).toISOString().slice(0,10),v=s.days[k];ck(Array.isArray(v)&&v.every((x,j)=>typeof x==='string'&&(j===0||x>v[j-1])),'Inventaire journalier invalide')}}
 validate(old);validate(current);ck(current.asOf>=old.asOf,'Retour de date');
 ck(ledger?.schema==='R10F-calendar-ledger-v1'&&Number.isSafeInteger(ledger.revision)&&ledger.revision>=0&&Array.isArray(ledger.records),'Journal invalide');
 const baseSame=same(old.source.slice(0,2),current.source.slice(0,2)),valid=[],stale=[];let prev='';
 for(const r of ledger.records){
  const t=Date.parse(r.date+'T00:00:00Z'),u=Date.parse(r.confirmedAsOf+'T00:00:00Z');ck(Number.isFinite(t)&&Number.isFinite(u)&&new Date(t).toISOString().slice(0,10)===r.date&&new Date(u).toISOString().slice(0,10)===r.confirmedAsOf&&r.date>prev&&r.date<r.confirmedAsOf&&Array.isArray(r.source)&&r.source.length===3&&r.source.every(hex)&&r.attestation==='all-training-recorded-in-utc-days','Confirmation invalide');prev=r.date;
  if(r.date>=current.asOf||!Object.hasOwn(current.days,r.date))continue;
  if(baseSame&&same(r.source,old.source)&&r.confirmedAsOf<=old.asOf&&Object.hasOwn(old.days,r.date)&&same(old.days[r.date],current.days[r.date]))valid.push(r.date);else stale.push(r.date);
 }
 return {validDays:valid.length,staleDays:stale.length,valid,stale,proof:valid.length?{schema:'R10E-explicit-calendar-v1',source:[...current.source],asOf:current.asOf,attestation:'all-training-recorded-in-utc-days',ranges:valid.map(date=>({from:date,to:date}))}:null,persisted:false,activationAuthorized:false};
}
export {snapshot,reconcileProof};
