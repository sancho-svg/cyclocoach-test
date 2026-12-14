import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
// Inventory only: no IndexedDB, no network, no restore, no training decision.
export const LIMITS=Object.freeze({archiveBytes:128*1024*1024,rides:2000,fitBytes:16*1024*1024,settings:256});
const known=['profile','availability','history','athlete','wellness','weather','tracking','sessions','feelings','gridHistory','sessionLinks','h5d2-real-links'];
const check=(x,m)=>{if(!x)throw Error(m)};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
function nibble(c){return c>=48&&c<=57?c-48:c>=97&&c<=102?c-87:-1}
function decode(s){
 if(typeof s!=='string'||s.length<28||s.length%2||s.length>2*LIMITS.fitBytes)return null;
 const a=new Uint8Array(s.length/2);
 for(let i=0;i<a.length;i++){const h=nibble(s.charCodeAt(2*i)),l=nibble(s.charCodeAt(2*i+1));if(h<0||l<0)return null;a[i]=16*h+l;}
 return a.buffer;
}
export async function inspectDocument(b,{active=()=>true,progress=()=>{}}={}){
 const guard=()=>check(active(),'Analyse interrompue');guard();
 check(object(b)&&b.format==='CycloCoach'&&b.version===1&&Array.isArray(b.rides)&&Array.isArray(b.settings),'Format de sauvegarde non reconnu');
 check(b.rides.length<=LIMITS.rides&&b.settings.length<=LIMITS.settings,'Archive hors limites du banc');
 const counts={entries:b.rides.length,validUnique:0,duplicates:0,invalidEntry:0,invalidHexOrSize:0,hashMismatch:0,crcOrStructureRejected:0,storedReportPresent:0,decodedBytes:0};
 const settings={entries:b.settings.length,knownKeys:0,unknownKeys:0,duplicates:0,invalidEntries:0,present:{}};
 const keys=new Set();
 for(const s of b.settings){
  if(!object(s)||typeof s.id!=='string'||!s.id.length||s.id.length>200||!s.value||typeof s.value!=='object'){settings.invalidEntries++;continue;}
  if(keys.has(s.id)){settings.duplicates++;continue;}keys.add(s.id);
  if(known.includes(s.id)){settings.knownKeys++;settings.present[s.id]=true;}else settings.unknownKeys++;
 }
 const seen=new Set();
 for(let i=0;i<b.rides.length;i++){
  guard();const r=b.rides[i];
  if(object(r)&&object(r.report))counts.storedReportPresent++;
  if(!object(r)||typeof r.id!=='string'||!/^[a-f0-9]{64}$/.test(r.id)){counts.invalidEntry++;}
  else {
   const raw=decode(r.fit);
   if(!raw)counts.invalidHexOrSize++;
   else {
    counts.decodedBytes+=raw.byteLength;const id=await hash(raw);guard();
    if(id!==r.id)counts.hashMismatch++;
    else if(seen.has(id))counts.duplicates++;
    else {
     try{checkEnvelope(raw);seen.add(id);counts.validUnique++;}
     catch{counts.crcOrStructureRejected++;}
    }
   }
  }
  progress(i+1,counts.entries);guard();
 }
 check(counts.validUnique+counts.duplicates+counts.invalidEntry+counts.invalidHexOrSize+counts.hashMismatch+counts.crcOrStructureRejected===counts.entries,'Comptage incohérent');
 return {schema:'R8A-backup-inventory-v1',format:'CycloCoach',version:1,counts,settings,fitEnvelopeOnly:true,settingsValuesValidated:false,storedReportsValidated:false,restoreAuthorized:false,learningEligible:false,persisted:false};
}
export async function inspectFile(file,{active=()=>true,progress=()=>{}}={}){
 check(file&&Number.isSafeInteger(file.size)&&file.size>0&&file.size<=LIMITS.archiveBytes&&typeof file.text==='function','Archive vide ou supérieure à 128 Mio');
 check(active(),'Analyse interrompue');const t=await file.text();check(active(),'Analyse interrompue');
 check(typeof t==='string'&&t.length<=LIMITS.archiveBytes,'Lecture hors limites');
 let b;try{b=JSON.parse(t);}catch{throw Error('JSON non reconnu');}
 return inspectDocument(b,{active,progress});
}
export function diagnostic(r){return r;}
export function lines(r){return JSON.stringify(r,null,2)+'\nInventaire uniquement : aucun transfert vers la base finale, aucun recalcul sportif. Les paramètres et anciens rapports ne sont pas encore validés.';}
