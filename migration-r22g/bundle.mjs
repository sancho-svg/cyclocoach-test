// R22G private context migration: authenticated encrypted portable file; no network.
import {canonicalLedger} from './legacy/banc-r10p-calendar-backup/backup.mjs';
import {validate as validateJournal} from './legacy/banc-r10s-wellbeing-journal/journal.mjs';
import {validateAvailability} from './legacy/banc-r11n-disponibilites/availability.mjs';
export const MAX=32*1024*1024;
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true}),MAGIC=enc.encode('CCAI22G1'),HEADER=36;
const check=(x,m='INVALID')=>{if(!x)throw Error(m)};
const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===k;
export const SOURCES=Object.freeze([
 {field:'calendar',name:'cyclocoach-r10o-local-calendar-pilot-v1',store:'ledger',validate:canonicalLedger},
 {field:'wellbeing',name:'cyclocoach-r10s-wellbeing-pilot-v1',store:'journal',validate:validateJournal},
 {field:'availability',name:'cyclocoach-r11n-availability-v1',store:'availability',validate:validateAvailability}
].map(Object.freeze));
export function validatePayload(p){
 check(keys(p,'availability|calendar|schema|wellbeing')&&p.schema==='R22G-private-context-v1');
 for(const s of SOURCES){const v=p[s.field];check(keys(v,'headPresent|value')&&typeof v.headPresent==='boolean'&&(v.headPresent?v.value!==null:v.value===null));if(v.headPresent)s.validate(v.value)}
 return p;
}
export function serialize(p){const bytes=enc.encode(JSON.stringify(validatePayload(p)));check(bytes.length>0&&bytes.length<=MAX,'SIZE');return bytes}
export async function fingerprint(p){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',serialize(p))),b=>b.toString(16).padStart(2,'0')).join('')}
export function counts(p){validatePayload(p);return {calendar:p.calendar.value?.records.length??0,wellbeing:p.wellbeing.value?.records.length??0,availability:p.availability.value?.days.length??0}}
async function key(pass,salt){
 check(typeof pass==='string'&&[...pass].length>=12&&pass.length<=256,'PASSWORD');
 const material=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function seal(p,pass){
 const data=serialize(p),h=new Uint8Array(HEADER);h.set(MAGIC);crypto.getRandomValues(h.subarray(8,24));crypto.getRandomValues(h.subarray(24,36));
 const k=await key(pass,h.subarray(8,24)),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv:h.subarray(24),additionalData:h,tagLength:128},k,data);
 return new Blob([h,cipher],{type:'application/octet-stream'});
}
export async function unseal(blob,pass){
 check(blob instanceof Blob&&blob.size>HEADER+16&&blob.size<=MAX+HEADER+16,'SIZE');
 const h=new Uint8Array(await blob.slice(0,HEADER).arrayBuffer());check(MAGIC.every((v,i)=>h[i]===v),'FORMAT');
 const k=await key(pass,h.subarray(8,24));let bytes;
 try{bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:h.subarray(24),additionalData:h,tagLength:128},k,await blob.slice(HEADER).arrayBuffer())}catch{throw Error('AUTH')}
 let p;try{p=JSON.parse(dec.decode(bytes));validatePayload(p)}catch{throw Error('INVALID')}
 check(serialize(p).length<=MAX,'SIZE');return p;
}
