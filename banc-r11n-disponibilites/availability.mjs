// R11N: availability only. A free day is not an exercise clearance or a confirmed rest day.
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const DAY=86400000,REAL='cyclocoach-r11n-availability-v1',PREFIX='cyclocoach-r11n-fixture-',SCHEMA='R11N-availability-v1';
const ck=(x,m)=>{if(!x)throw Error(m)};
const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===k;
function day(s){ck(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),'Date invalide');const t=Date.parse(s+'T00:00:00Z');ck(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s,'Date invalide');return t/DAY}
const iso=n=>new Date(n*DAY).toISOString().slice(0,10);
export function horizon(now){
 const asOf=localDay(now),n=day(asOf),m=n-(new Date(n*DAY).getUTCDay()+6)%7;
 return {asOf,monday:iso(m),days:Array.from({length:14},(_,i)=>({date:iso(m+i),week:i<7?0:1,editable:m+i>=n,today:m+i===n}))};
}
export function emptyAvailability(){return {schema:SCHEMA,revision:0,days:[]}}
export function validateAvailability(l){
 ck(keys(l,'days|revision|schema')&&l.schema===SCHEMA&&Number.isSafeInteger(l.revision)&&l.revision>=0&&Array.isArray(l.days)&&l.days.length<=3660&&(l.revision>0||l.days.length===0),'Registre invalide');
 let last='';
 for(const r of l.days){ck(keys(r,'available|date')&&typeof r.available==='boolean'&&day(r.date)>=0&&r.date>last,'Journée invalide ou dupliquée');last=r.date}
 return l;
}
export function availabilityView(l,now){
 validateAvailability(l);const h=horizon(now),by=new Map(l.days.map(r=>[r.date,r.available]));
 return {...h,revision:l.revision,days:h.days.map(d=>({...d,status:!by.has(d.date)?'unknown':by.get(d.date)?'available':'unavailable',candidate:null,minutes:null,requiresDayReview:true})),activePrescription:false,confirmedRestInferred:false,fitnessEstimated:false};
}
export function setAvailability(l,c,now){
 validateAvailability(l);const h=horizon(now);
 ck(keys(c,'asOf|expectedRevision|explicit|selected')&&c.explicit===true&&c.asOf===h.asOf&&c.expectedRevision===l.revision&&Array.isArray(c.selected)&&new Set(c.selected).size===c.selected.length,'Sélection non confirmée ou périmée');
 const allowed=new Set(h.days.filter(d=>d.editable).map(d=>d.date));ck(c.selected.every(d=>allowed.has(d)),'Jour non sélectionnable');
 const chosen=new Set(c.selected),days=[...l.days.filter(d=>!allowed.has(d.date)).map(d=>({...d})),...Array.from(allowed,date=>({date,available:chosen.has(date)}))].sort((a,b)=>a.date.localeCompare(b.date));
 if(JSON.stringify(days)===JSON.stringify(l.days))return l;
 ck(l.revision<Number.MAX_SAFE_INTEGER,'Révision saturée');
 return validateAvailability({schema:SCHEMA,revision:l.revision+1,days});
}
export function publicAvailability(l,now){
 const v=availabilityView(l,now),editable=v.days.filter(d=>d.editable);
 return {availabilityRead:true,availableDays:editable.filter(d=>d.status==='available').length,unavailableDays:editable.filter(d=>d.status==='unavailable').length,unknownDays:editable.filter(d=>d.status==='unknown').length,selectionDatesExported:false,confirmedRestInferred:false,activePrescription:false,individualDurationPrescribed:false};
}
const guard=n=>ck(n===REAL||typeof n==='string'&&/^cyclocoach-r11n-fixture-[A-Za-z0-9_-]{1,100}$/.test(n),'Base interdite');
export function openAvailability(name=REAL){guard(name);return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;r.onupgradeneeded=()=>r.result.createObjectStore('availability');r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>db.close();if(failed)db.close();else ok(db)};r.onerror=()=>no(Error('Ouverture refusée'));r.onblocked=()=>{failed=true;no(Error('Base occupée'))}})}
export function readAvailability(db){guard(db.name);return new Promise((ok,no)=>{const tx=db.transaction('availability','readonly'),r=tx.objectStore('availability').get('head');let l;r.onsuccess=()=>{try{l=validateAvailability(r.result??emptyAvailability())}catch{tx.abort()}};tx.oncomplete=()=>ok(l);tx.onabort=tx.onerror=()=>no(Error('Lecture refusée'))})}
export function writeAvailability(db,c,{now=()=>Date.now(),active=()=>true}={}){guard(db.name);const cmd=JSON.parse(JSON.stringify(c));return new Promise((ok,no)=>{const tx=db.transaction('availability','readwrite'),st=tx.objectStore('availability'),r=st.get('head');let l;tx.oncomplete=()=>ok(l);tx.onabort=tx.onerror=()=>no(Error('Transaction refusée'));r.onsuccess=()=>{try{if(!active())throw Error('Interruption');const old=r.result??emptyAvailability();l=setAvailability(old,cmd,now());if(!active())throw Error('Interruption');if(l!==old)st.put(l,'head')}catch{try{tx.abort()}catch{}}}})}
export function dropFixture(name){guard(name);ck(name.startsWith(PREFIX),'Suppression réelle interdite');return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>ok();r.onerror=r.onblocked=()=>no(Error('Nettoyage refusé'))})}
export {REAL,PREFIX};
