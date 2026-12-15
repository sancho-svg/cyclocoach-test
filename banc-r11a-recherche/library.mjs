// R11B — bounded local bibliographic snapshots, never scientific approval.
import {TOPICS} from './research.mjs';
const schema='R11B-library-v1',REAL='cyclocoach-r11b-library-v1',PREFIX='cyclocoach-r11b-fixture-';
const ck=(ok,msg)=>{if(!ok)throw Error(msg)};
const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===k;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const clone=o=>JSON.parse(JSON.stringify(o));
const integer=Number.isSafeInteger;
const dateOK=n=>integer(n)&&n>=0&&n<=8640000000000000;
const topicOK=t=>typeof t==='string'&&own(TOPICS,t);
const recordOK=(r,year)=>keys(r,'pmid|title|url|verification|year')&&typeof r.pmid==='string'&&/^[1-9][0-9]{0,9}$/.test(r.pmid)&&typeof r.title==='string'&&r.title===r.title.trim()&&r.title.length>0&&r.title.length<=1000&&!/[\x00-\x1f\x7f<>]/.test(r.title)&&integer(r.year)&&r.year>=1900&&r.year<=year&&r.url==='https://pubmed.ncbi.nlm.nih.gov/'+r.pmid+'/'&&r.verification==='unreviewed-metadata';
function validatePage(p,at){
 ck(dateOK(at)&&keys(p,'activePrescription|conflicts|duplicates|exhaustive|hitCount|ignored|order|persisted|personalDataIncludedInQuery|provider|records|schema|scientificReviewCompleted|topic')&&p.schema==='R11A-bibliographic-discovery-v1'&&p.provider==='Europe PMC'&&topicOK(p.topic)&&p.order==='publication-year-descending-within-first-page'&&['activePrescription','exhaustive','persisted','personalDataIncludedInQuery','scientificReviewCompleted'].every(k=>p[k]===false),'Page bibliographique invalide');
 ck(['hitCount','ignored','duplicates','conflicts'].every(k=>integer(p[k])&&p[k]>=0)&&p.ignored<=20&&p.duplicates<=20&&p.conflicts<=p.duplicates&&Array.isArray(p.records)&&p.records.length<=20&&p.hitCount>=p.records.length,'Compteurs bibliographiques invalides');
 const year=new Date(at).getUTCFullYear(),ids=new Set();
 for(const r of p.records){ck(recordOK(r,year)&&!ids.has(r.pmid),'Référence invalide ou dupliquée');ids.add(r.pmid)}
 ck(p.records.every((r,i)=>i===0||p.records[i-1].year>r.year||p.records[i-1].year===r.year&&p.records[i-1].pmid.localeCompare(r.pmid)<0),'Ordre des résultats invalide');
 return p;
}
export function emptyLibrary(){return {schema,revision:0,pages:[]}}
export function validateLibrary(l,now){
 ck(dateOK(now)&&keys(l,'pages|revision|schema')&&l.schema===schema&&integer(l.revision)&&l.revision>=0&&Array.isArray(l.pages)&&l.pages.length<=Object.keys(TOPICS).length&&l.revision>=l.pages.length,'Bibliothèque invalide');
 let prior='';
 for(const s of l.pages){ck(keys(s,'fetchedAt|page')&&dateOK(s.fetchedAt)&&s.fetchedAt<=now,'Date bibliographique invalide');validatePage(s.page,s.fetchedAt);ck(s.page.topic>prior,'Sujet dupliqué ou ordre invalide');prior=s.page.topic}
 return l;
}
export function savePage(l,cmd,now){
 validateLibrary(l,now);ck(keys(cmd,'expectedRevision|explicit|fetchedAt|page')&&cmd.explicit===true&&cmd.expectedRevision===l.revision&&dateOK(cmd.fetchedAt)&&cmd.fetchedAt<=now,'Enregistrement non confirmé');
 validatePage(cmd.page,cmd.fetchedAt);
 const old=l.pages.find(s=>s.page.topic===cmd.page.topic);
 if(old){ck(cmd.fetchedAt>=old.fetchedAt,'Résultat ancien refusé');if(cmd.fetchedAt===old.fetchedAt){ck(JSON.stringify(cmd.page)===JSON.stringify(old.page),'Résultat différent à date identique');return l}}
 // A conflicting or empty refresh must not erase a previously useful list.
 ck(!old?.page.records.length||cmd.page.records.length>0,'Actualisation vide : résultats précédents conservés');
 ck(l.revision<Number.MAX_SAFE_INTEGER,'Révision saturée');
 return validateLibrary({schema,revision:l.revision+1,pages:[...l.pages.filter(s=>s.page.topic!==cmd.page.topic).map(clone),{fetchedAt:cmd.fetchedAt,page:clone(cmd.page)}].sort((a,b)=>a.page.topic<b.page.topic?-1:1)},now);
}
export function readTopic(l,topic,now){
 validateLibrary(l,now);ck(topicOK(topic),'Sujet inconnu');
 const x=l.pages.find(s=>s.page.topic===topic);
 if(!x)return {status:'not-saved',records:[],scientificReviewCompleted:false,activePrescription:false};
 const ageMs=now-x.fetchedAt;
 return {status:ageMs>=30*86400000?'refresh-suggested':'saved',fetchedAt:x.fetchedAt,ageMs,records:clone(x.page.records),hitCount:x.page.hitCount,scientificReviewCompleted:false,activePrescription:false,exhaustive:false,source:'local-snapshot'};
}
function guard(name){ck(name===REAL||typeof name==='string'&&/^cyclocoach-r11b-fixture-[A-Za-z0-9_-]{1,100}$/.test(name),'Base interdite')}
export function openLibrary(name=REAL){guard(name);return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;r.onupgradeneeded=()=>r.result.createObjectStore('library');r.onsuccess=()=>{const d=r.result;d.onversionchange=()=>d.close();if(failed)d.close();else ok(d)};r.onerror=()=>no(Error('Ouverture refusée'));r.onblocked=()=>{failed=true;no(Error('Base occupée'))}})}
export function readLibrary(db,now=Date.now()){guard(db.name);return new Promise((ok,no)=>{const tx=db.transaction('library','readonly'),r=tx.objectStore('library').get('head');let l;r.onsuccess=()=>{try{l=validateLibrary(r.result??emptyLibrary(),now)}catch{tx.abort()}};tx.oncomplete=()=>ok(l);tx.onabort=tx.onerror=()=>no(Error('Lecture refusée'))})}
export function storePage(db,cmd,{now=()=>Date.now(),active=()=>true}={}){guard(db.name);const c=clone(cmd);return new Promise((ok,no)=>{const tx=db.transaction('library','readwrite'),st=tx.objectStore('library'),r=st.get('head');let l;tx.oncomplete=()=>ok(l);tx.onabort=tx.onerror=()=>no(Error('Transaction refusée'));r.onsuccess=()=>{try{if(!active()){tx.abort();return}const old=r.result??emptyLibrary();l=savePage(old,c,now());if(!active()){tx.abort();return}if(l!==old)st.put(l,'head')}catch{try{tx.abort()}catch{}}}})}
export function dropFixture(name){guard(name);ck(name.startsWith(PREFIX),'Suppression réelle interdite');return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>ok();r.onerror=r.onblocked=()=>no(Error('Nettoyage refusé'))})}
export {REAL,PREFIX};
