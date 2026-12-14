// R4-P2 : données fictives uniquement. Aucun parseur FIT, accès disque ou activation.
import {createJournal} from './prototype/prescription.mjs';
const copy=structuredClone;
const check=(x,m)=>{if(!x)throw Error(m)};
const id=x=>typeof x==='string'&&/^fixture-[a-zA-Z0-9_-]{1,80}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const time=x=>Number.isSafeInteger(x)&&x>=0&&x<=4102444800000;
const kind=x=>['road','indoor','unknown'].includes(x);
const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
function canonical(x){if(x===null||typeof x==='string'||typeof x==='boolean'||Number.isFinite(x))return JSON.stringify(x);if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';check(x&&Object.getPrototypeOf(x)===Object.prototype,'Valeur non canonique');return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}'}
async function bytesHash(b){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('')}
export const fingerprint=x=>bytesHash(new TextEncoder().encode(canonical(x)));
// Provisional matching window; no confidence score or automatic merge.
export const LIMITS=Object.freeze({startDeltaMs:180000,endDeltaMs:180000,minimumOverlap:0.9});
export async function createAssociationCatalog({mode,sessions,files}){
 check(mode==='simulation'&&Array.isArray(sessions)&&Array.isArray(files)&&sessions.length<=100&&files.length<=100,'Catalogue fictif requis');
 const inputs=copy({sessions,files}), ss=[],fs=[], seenSession=new Set(),seenFile=new Set(),byDigest=new Map();
 for(const row of inputs.sessions){
  check(exact(row,['archive','trustedHead','kind'])&&hash(row.trustedHead)&&kind(row.kind),'Séance invalide');
  const j=await createJournal(row.archive.context,row.archive,row.trustedHead),a=j.export(),v=j.view();
  check(!seenSession.has(v.reference.sessionId),'Identifiant séance dupliqué');seenSession.add(v.reference.sessionId);
  const r={sessionId:v.reference.sessionId,head:j.head,prescriptionId:v.reference.prescriptionId,route:v.reference.route,profileVersion:v.reference.profileVersion,kind:row.kind,start:a.events[0].event.at,end:a.events.at(-1).event.at,lifecycle:v.lifecycle,report:null};
  if(v.lifecycle==='stopped')r.report=j.report({sessionId:r.sessionId,head:r.head});ss.push(r);
 }
 for(const f of inputs.files){
  check(exact(f,['id','bytes','metadata'])&&id(f.id)&&f.bytes instanceof Uint8Array&&f.bytes.length>0&&f.bytes.length<=1024*1024,'Fichier fictif invalide');
  check(!seenFile.has(f.id),'Identifiant fichier dupliqué');seenFile.add(f.id);
  const m=f.metadata;check(exact(m,['kind','start','end','source'])&&kind(m.kind)&&m.source==='fixture-metadata'&&(m.start===null||time(m.start))&&(m.end===null||time(m.end))&&(m.start===null||m.end===null||m.end>m.start),'Métadonnées invalides');
  const digest=await bytesHash(f.bytes), metadataHash=await fingerprint(m);
  const found=byDigest.get(digest);
  if(found){check(found.metadataHash===metadataHash,'Même original, métadonnées contradictoires');found.aliases.push(f.id)}else{const r={sha256:digest,metadataHash,metadata:m,aliases:[f.id]};fs.push(r);byDigest.set(digest,r)}
 }
 ss.sort((a,b)=>a.sessionId.localeCompare(b.sessionId));fs.sort((a,b)=>a.sha256.localeCompare(b.sha256));for(const f of fs)f.aliases.sort();
 const candidates=[],excluded=[];
 for(const s of ss)for(const f of fs){const m=f.metadata;let reason=null,evidence=null;
  if(s.lifecycle!=='stopped')reason='session-not-closed';else if(s.end<=s.start)reason='session-time-invalid';else if(s.kind==='unknown'||m.kind==='unknown'||m.start===null||m.end===null)reason='insufficient-metadata';else if(s.kind!==m.kind)reason='activity-kind-conflict';else{
   const startDeltaMs=Math.abs(s.start-m.start),endDeltaMs=Math.abs(s.end-m.end),overlap=Math.max(0,Math.min(s.end,m.end)-Math.max(s.start,m.start)),overlapRatio=overlap/Math.max(s.end-s.start,m.end-m.start);evidence={startDeltaMs,endDeltaMs,overlapRatio};
   if(startDeltaMs>LIMITS.startDeltaMs||endDeltaMs>LIMITS.endDeltaMs||overlapRatio<LIMITS.minimumOverlap)reason='time-incompatible';
  }
  if(reason)excluded.push({sessionId:s.sessionId,fileSha256:f.sha256,reason,evidence});else{const binding={sessionId:s.sessionId,journalHead:s.head,prescriptionId:s.prescriptionId,fileSha256:f.sha256,metadataHash:f.metadataHash};candidates.push({key:await fingerprint(binding),binding,evidence,status:'confirmation-required'});}
 }
 for(const c of candidates){if(candidates.some(d=>d!==c&&(d.binding.sessionId===c.binding.sessionId||d.binding.fileSha256===c.binding.fileSha256)))c.status='ambiguous-confirmation-required'}
 const data={schema:'R4-P2-v1',mode,limits:LIMITS,sessions:ss,files:fs,candidates,excluded};const head=await fingerprint(data);
 // No real merge, scores or activation. The catalogue exposes copies only.
 return Object.freeze({head,view:()=>copy(data),candidate:key=>copy(candidates.find(c=>c.key===key)??null),report:key=>{const c=candidates.find(c=>c.key===key);check(c,'Candidat absent');return copy(ss.find(s=>s.sessionId===c.binding.sessionId).report)}});
}
