import {localDay,localInventory} from '../banc-r10h-local-calendar/local.mjs';
function dayInventory(catalog,now){
 const inv=localInventory(catalog,now),days=Object.fromEntries(inv.rows.map(r=>[r.date,[]]));
 for(const a of catalog.manifest.activities){
  const k=JSON.parse(a.reviewKey),start=631065600000+k[0]*1000,end=start+k[1],first=Date.parse(localDay(start)+'T00:00:00Z'),last=Date.parse(localDay(end-1)+'T00:00:00Z');
  const token=JSON.stringify([a.primary.source,a.primary.id,a.kind,a.reviewKey,a.alternate??null,a.proof??null]);
  for(let n=first;n<=last;n+=86400000){const date=new Date(n).toISOString().slice(0,10);if(Object.hasOwn(days,date))days[date].push(token);}
 }
 for(const r of inv.rows){days[r.date].sort();if(days[r.date].length!==r.overlaps)throw Error('Inventaire local divergent')}
 return {zone:inv.zone,asOf:inv.asOf,source:[...catalog.source],days};
}
function validDate(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s}
function checkLedger(l){
 const ck=(v,m)=>{if(!v)throw Error(m)},hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
 ck(l?.schema==='R10O-local-ledger-v1'&&l.zone==='Europe/Paris'&&Number.isSafeInteger(l.revision)&&l.revision>=0&&Array.isArray(l.records)&&l.records.length<=10000,'Journal invalide');
 let prev='';for(const r of l.records){ck(validDate(r.date)&&validDate(r.confirmedAsOf)&&r.date>prev&&r.date<r.confirmedAsOf&&Array.isArray(r.base)&&r.base.length===2&&r.base.every(hex)&&Array.isArray(r.tokens)&&r.tokens.every((x,i)=>typeof x==='string'&&x.length<=4096&&(i===0||x>r.tokens[i-1]))&&r.attestation==='all-cycling-sessions-recorded-in-local-days','Confirmation invalide');prev=r.date;}
 return l;
}
function emptyLedger(){return {schema:'R10O-local-ledger-v1',zone:'Europe/Paris',revision:0,records:[]}}
function reconcile(l,s){
 checkLedger(l);const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),valid=[],stale=[];
 for(const r of l.records){if(r.date>=s.asOf||!Object.hasOwn(s.days,r.date))continue;
  if(r.confirmedAsOf<=s.asOf&&same(r.base,s.source.slice(0,2))&&same(r.tokens,s.days[r.date]))valid.push(r.date);else stale.push(r.date)}
 return {valid,stale,proof:valid.length?{schema:'R10N-local-confirmation-v1',zone:s.zone,asOf:s.asOf,source:[...s.source],attestation:'all-cycling-sessions-recorded-in-local-days',ranges:valid.map(date=>({from:date,to:date}))}:null};
}
function applySelection(l,s,command){
 checkLedger(l);const ck=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 ck(command?.expectedRevision===l.revision&&command.attestation==='all-cycling-sessions-recorded-in-local-days'&&command.asOf===s.asOf&&same(command.source,s.source)&&Array.isArray(command.dates)&&command.dates.length<=42,'Confirmation ou révision divergente');
 const selected=new Set(command.dates);
 ck(selected.size===command.dates.length&&command.dates.every(d=>validDate(d)&&d<s.asOf&&Object.hasOwn(s.days,d)),'Date non confirmable');
 const map=new Map(l.records.map(r=>[r.date,r]));
 for(const d of Object.keys(s.days)){if(d>=s.asOf)continue;if(!selected.has(d)){map.delete(d);continue}
  const old=map.get(d);
  if(old&&old.confirmedAsOf<=s.asOf&&same(old.base,s.source.slice(0,2))&&same(old.tokens,s.days[d]))continue;
  map.set(d,{date:d,confirmedAsOf:s.asOf,base:s.source.slice(0,2),tokens:[...s.days[d]],attestation:command.attestation});
 }
 const records=[...map.values()].sort((a,b)=>a.date.localeCompare(b.date));
 if(same(records,l.records))return l;
 return checkLedger({...l,revision:l.revision+1,records});
}
const REAL='cyclocoach-r10o-local-calendar-pilot-v1',PREFIX='cyclocoach-r10o-fixture-';
const guard=name=>{if(name!==REAL&&!(typeof name==='string'&&name.startsWith(PREFIX)))throw Error('Base interdite')};
function openLedger(name=REAL,{create=true}={}){guard(name);return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;r.onupgradeneeded=()=>{if(!create){failed=true;r.transaction.abort();no(Error('Base de confirmations absente'));return}r.result.createObjectStore('ledger')};r.onerror=()=>no(Error('Ouverture refusée'));r.onblocked=()=>{failed=true;no(Error('Base occupée'))};r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)}})}
function dropFixture(name){if(!name.startsWith(PREFIX))throw Error('Suppression réelle interdite');return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>ok();r.onerror=()=>no(Error('Nettoyage refusé'));r.onblocked=()=>no(Error('Base occupée'))})}
function readLedger(db){guard(db.name);return new Promise((ok,no)=>{const tx=db.transaction('ledger','readonly'),r=tx.objectStore('ledger').get('head');let l;r.onsuccess=()=>{try{l=checkLedger(r.result??emptyLedger())}catch{tx.abort()}};tx.oncomplete=()=>ok(l);tx.onabort=()=>no(Error('Lecture refusée'));tx.onerror=()=>no(Error('Lecture refusée'))})}
function writeLedger(db,s,command,{active=()=>true,abortForTest=false}={}){guard(db.name);return new Promise((ok,no)=>{const tx=db.transaction('ledger','readwrite'),store=tx.objectStore('ledger'),r=store.get('head');let next;tx.oncomplete=()=>ok(next);tx.onabort=()=>no(Error('Transaction refusée'));tx.onerror=()=>no(Error('Transaction refusée'));r.onsuccess=()=>{try{if(!active())return tx.abort();const old=checkLedger(r.result??emptyLedger());next=applySelection(old,s,command);if(abortForTest)return tx.abort();if(next!==old)store.put(next,'head')}catch{try{tx.abort()}catch{}}}})}
export {REAL,PREFIX,dayInventory,checkLedger,emptyLedger,reconcile,applySelection,openLedger,readLedger,writeLedger,dropFixture};