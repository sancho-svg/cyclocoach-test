import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const KEYS=["fatigue","legs","sleep","stress","health"],OPTIONS={"fatigue":["unknown","low","moderate","high"],"legs":["unknown","fresh","heavy","pain"],"sleep":["unknown","good","average","poor"],"stress":["unknown","low","moderate","high"],"health":["unknown","usual","unwell","warning"]};
function empty(){return {schema:'R10S-wellbeing-v1',zone:'Europe/Paris',revision:0,records:[]}}
function validFeel(f){return !!f&&typeof f==='object'&&!Array.isArray(f)&&Object.keys(f).sort().join('|')===[...KEYS].sort().join('|')&&KEYS.every(k=>OPTIONS[k].includes(f[k]))}
function validate(j){
 if(j?.schema!=='R10S-wellbeing-v1'||j.zone!=='Europe/Paris'||!Number.isSafeInteger(j.revision)||j.revision<0||!Array.isArray(j.records)||j.records.length>10000||Object.keys(j).sort().join('|')!=='records|revision|schema|zone')throw Error('Journal invalide');
 let last='';for(const r of j.records){if(!r||Object.keys(r).sort().join('|')!=='date|feel|observedAt'||!Number.isSafeInteger(r.observedAt)||r.observedAt<0||r.date!==localDay(r.observedAt)||r.date<=last||!validFeel(r.feel)||KEYS.every(k=>r.feel[k]==='unknown'))throw Error('Observation invalide');last=r.date}
 return j;
}
function change(j,cmd,now){
 validate(j);if(!Number.isSafeInteger(now)||now<0||cmd?.expectedRevision!==j.revision||cmd.explicit!==true||cmd.date!==localDay(now)||!['save','remove'].includes(cmd.action)||j.records.some(r=>r.observedAt>now))throw Error('Commande refusée');
 const old=j.records.find(r=>r.date===cmd.date);
 if(cmd.action==='save'&&(!validFeel(cmd.feel)||KEYS.every(k=>cmd.feel[k]==='unknown')))throw Error('Ressenti non renseigné');
 if(cmd.action==='remove'&&!old)return j;
 const records=j.records.filter(r=>r.date!==cmd.date);
 if(cmd.action==='save')records.push({date:cmd.date,observedAt:now,feel:Object.fromEntries(KEYS.map(k=>[k,cmd.feel[k]]))});
 return validate({...j,revision:j.revision+1,records:records.sort((a,b)=>a.date.localeCompare(b.date))});
}
function summarize(j,now){
 validate(j);if(!Number.isSafeInteger(now)||now<0||j.records.some(r=>r.observedAt>now))throw Error('Horloge incohérente');
 const date=localDay(now),end=Date.parse(date+'T00:00:00Z'),today=j.records.find(r=>r.date===date)??null;
 const periods=[7,28].map(days=>{
  const first=new Date(end-(days-1)*86400000).toISOString().slice(0,10),rs=j.records.filter(r=>r.date>=first&&r.date<=date);
  const fields={};for(const k of KEYS){const counts=Object.fromEntries(OPTIONS[k].filter(v=>v!=='unknown').map(v=>[v,0]));let known=0;for(const r of rs){const v=r.feel[k];if(v!=='unknown'){known++;counts[v]++}}fields[k]={known,unknown:days-known,counts}}
  return {days,daysRecorded:rs.length,fields};
 });
 return {date,today,periods,latestDate:j.records.at(-1)?.date??null,currentStateInferred:false,scoreComputed:false,activePrescription:false};
}
const REAL='cyclocoach-r10s-wellbeing-pilot-v1',PREFIX='cyclocoach-r10s-fixture-';
const guard=n=>{if(typeof n!=='string'||(n!==REAL&&!n.startsWith(PREFIX)))throw Error('Base interdite')};
function openJournal(n=REAL){guard(n);return new Promise((ok,no)=>{const r=indexedDB.open(n,1);r.onupgradeneeded=()=>r.result.createObjectStore('journal');r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result)};r.onerror=()=>no(Error('Ouverture refusée'));r.onblocked=()=>no(Error('Base occupée'))})}
function readJournal(db){guard(db.name);return new Promise((ok,no)=>{const tx=db.transaction('journal','readonly'),r=tx.objectStore('journal').get('head');let j;r.onsuccess=()=>{try{j=validate(r.result??empty())}catch{tx.abort()}};tx.oncomplete=()=>ok(j);tx.onabort=tx.onerror=()=>no(Error('Lecture refusée'))})}
function writeJournal(db,cmd,{active=()=>true,now=()=>Date.now(),abortForTest=false}={}){guard(db.name);return new Promise((ok,no)=>{const tx=db.transaction('journal','readwrite'),st=tx.objectStore('journal'),r=st.get('head');let j;tx.oncomplete=()=>ok(j);tx.onabort=tx.onerror=()=>no(Error('Écriture refusée ou annulée'));r.onsuccess=()=>{try{if(!active()||abortForTest)return tx.abort();const old=validate(r.result??empty());j=change(old,cmd,now());if(j!==old)st.put(j,'head')}catch{try{tx.abort()}catch{}}}})}
function dropFixture(n){if(typeof n!=='string'||!n.startsWith(PREFIX))throw Error('Suppression réelle interdite');return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(n);r.onsuccess=()=>ok();r.onerror=r.onblocked=()=>no(Error('Nettoyage refusé'))})}
export {KEYS,OPTIONS,REAL,PREFIX,empty,validate,change,summarize,openJournal,readJournal,writeJournal,dropFixture};
