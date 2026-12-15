function validateLedger(l){
 const ck=(v,m)=>{if(!v)throw Error(m)};
 const day=s=>{ck(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),'Date invalide');const t=Date.parse(s+'T00:00:00Z');ck(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s,'Date invalide');return t/86400000};
 const source=s=>Array.isArray(s)&&s.length===3&&s.every(x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x));
 ck(l?.schema==='R10F-calendar-ledger-v1'&&Number.isSafeInteger(l.revision)&&l.revision>=0&&Array.isArray(l.records)&&l.records.length<=10000,'Journal invalide');
 let prev='';
 for(const r of l.records){ck(r.date>prev&&source(r.source)&&day(r.date)<day(r.confirmedAsOf)&&r.attestation==='all-training-recorded-in-utc-days','Confirmation invalide');prev=r.date;}
 return l;
}
function emptyLedger(){return {schema:'R10F-calendar-ledger-v1',revision:0,records:[]}}
function applyLedger(l,command){
 validateLedger(l);
 const ck=(v,m)=>{if(!v)throw Error(m)};
 const day=s=>{ck(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),'Date invalide');const t=Date.parse(s+'T00:00:00Z');ck(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s,'Date invalide');return t/86400000};
 ck(command?.expectedRevision===l.revision&&['confirm','revoke'].includes(command.action),'Révision ou action divergente');
 ck(Array.isArray(command.source)&&command.source.length===3&&command.source.every(x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)),'Source invalide');
 const end=day(command.asOf);ck(Array.isArray(command.ranges)&&command.ranges.length>0&&command.ranges.length<=42,'Périodes invalides');
 if(command.action==='confirm')ck(command.attestation==='all-training-recorded-in-utc-days','Attestation explicite obligatoire');
 const dates=new Set();
 for(const r of command.ranges){let a=day(r.from),b=day(r.to);ck(a>=end-42&&a<=b&&b<end,'Période non clôturable');for(let n=a;n<=b;n++){const s=new Date(n*86400000).toISOString().slice(0,10);ck(!dates.has(s),'Période dupliquée');dates.add(s)}}
 const map=new Map(l.records.map(r=>[r.date,r]));
 for(const date of dates){const old=map.get(date);
  if(command.action==='revoke'){map.delete(date);continue}
  if(old&&JSON.stringify(old.source)===JSON.stringify(command.source))continue;
  map.set(date,{date,source:[...command.source],confirmedAsOf:command.asOf,attestation:command.attestation});
 }
 const records=[...map.values()].sort((a,b)=>a.date.localeCompare(b.date));
 if(JSON.stringify(records)===JSON.stringify(l.records))return l;
 return validateLedger({schema:l.schema,revision:l.revision+1,records});
}
function currentProof(l,source,asOf){
 validateLedger(l);
 const ck=(v,m)=>{if(!v)throw Error(m)};
 ck(Array.isArray(source)&&source.length===3&&source.every(x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)),'Source invalide');
 const t=Date.parse(asOf+'T00:00:00Z');ck(typeof asOf==='string'&&Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===asOf,'Date invalide');
 const first=new Date(t-42*86400000).toISOString().slice(0,10);
 const relevant=l.records.filter(r=>r.date>=first&&r.date<asOf);
 const valid=relevant.filter(r=>r.confirmedAsOf<=asOf&&JSON.stringify(r.source)===JSON.stringify(source));
 return {validDays:valid.length,staleDays:relevant.length-valid.length,proof:valid.length?{schema:'R10E-explicit-calendar-v1',source:[...source],asOf,attestation:'all-training-recorded-in-utc-days',ranges:valid.map(r=>({from:r.date,to:r.date}))}:null};
}
const PREFIX='cyclocoach-r10f-fixture-';
const guard=name=>{if(typeof name!=='string'||!name.startsWith(PREFIX))throw Error('Base non fictive interdite')};
function openFixture(name){guard(name);return new Promise((ok,no)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore('ledger');r.onerror=()=>no(Error('Ouverture refusée'));r.onblocked=()=>no(Error('Base occupée'));r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result)}})}
function dropFixture(name){guard(name);return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>ok();r.onerror=()=>no(Error('Nettoyage refusé'));r.onblocked=()=>no(Error('Base occupée'))})}
function readFixture(db){guard(db.name);return new Promise((ok,no)=>{const tx=db.transaction('ledger','readonly'),r=tx.objectStore('ledger').get('head');let l; r.onsuccess=()=>{try{l=validateLedger(r.result??emptyLedger())}catch{tx.abort()}};tx.oncomplete=()=>ok(l);tx.onabort=()=>no(Error('Lecture refusée'));tx.onerror=()=>no(Error('Lecture refusée'))})}
function writeFixture(db,command,{active=()=>true,abortForTest=false}={}){guard(db.name);return new Promise((ok,no)=>{const tx=db.transaction('ledger','readwrite'),s=tx.objectStore('ledger'),r=s.get('head');let next;const abort=()=>{try{tx.abort()}catch{}};tx.oncomplete=()=>ok(next);tx.onabort=()=>no(Error('Transaction refusée'));tx.onerror=()=>no(Error('Transaction refusée'));r.onsuccess=()=>{try{if(!active())return abort();const old=validateLedger(r.result??emptyLedger());next=applyLedger(old,command);if(abortForTest)return abort();if(next!==old)s.put(next,'head')}catch{abort()}}})}
export {validateLedger,emptyLedger,applyLedger,currentProof,PREFIX,openFixture,dropFixture,readFixture,writeFixture};