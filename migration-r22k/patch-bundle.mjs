// R22K: exactly one FIT + two legacy setting categories + root provenance/report.
// A sealed local candidate, not an active setting conversion.
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true}),MAGIC=enc.encode('CCAI22K1'),HEADER=36,MAX=48*1024*1024;
const check=(x,m='INVALID')=>{if(!x)throw Error(m)};
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===k;
const ids=['availability','wellness'];
export const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
const fitHex=s=>typeof s==='string'&&s.length>=28&&s.length<=32*1024*1024&&s.length%2===0&&/^[a-f0-9]+$/.test(s);
export function fromHex(s){check(fitHex(s));const b=new Uint8Array(s.length/2);for(let i=0;i<b.length;i++)b[i]=parseInt(s.slice(i*2,i*2+2),16);return b}
export function toHex(b){const bytes=new Uint8Array(b),parts=[],table=Array.from({length:256},(_,i)=>i.toString(16).padStart(2,'0'));for(let i=0;i<bytes.length;i+=65536)parts.push(Array.from(bytes.subarray(i,i+65536),x=>table[x]).join(''));return parts.join('')}
const day=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
function recognized(id,record){
 if(record===null)return true;
 const v=record.value;
 if(id==='availability')return !!v&&typeof v==='object'&&!Array.isArray(v)&&Object.entries(v).every(([d,n])=>day(d)&&Number.isInteger(n)&&n>=0&&n<=600);
 return keys(v,'goals|journal')&&Array.isArray(v.journal)&&Array.isArray(v.goals)&&v.journal.length<=10000&&v.goals.length<=10000&&v.journal.every(j=>keys(j,'date|fatigue|note|pain|sleep')&&day(j.date)&&Number.isInteger(j.fatigue)&&j.fatigue>=0&&j.fatigue<=10&&['good','normal','poor'].includes(j.sleep)&&typeof j.pain==='boolean'&&typeof j.note==='string'&&j.note.length<=1000)&&v.goals.every(g=>keys(g,'date|horizon|kind|note')&&day(g.date)&&['court','moyen','long'].includes(g.horizon)&&['endurance','cadence'].includes(g.kind)&&typeof g.note==='string'&&g.note.length<=200);
}
export function validate(p){
 check(keys(p,'changes|fit|prior|root|schema|target')&&p.schema==='R22K-private-delta-v1');
 check(keys(p.prior,'base|count|proof')&&hex(p.prior.base)&&hex(p.prior.proof)&&Number.isSafeInteger(p.prior.count)&&p.prior.count>=1&&p.prior.count<10000);
 check(keys(p.target,'base|count|proof')&&p.target.base===p.prior.base&&p.target.count===p.prior.count+1&&hex(p.target.proof));
 check(keys(p.fit,'hex|id')&&hex(p.fit.id)&&fitHex(p.fit.hex));
 check(keys(p.root,'id|report')&&hex(p.root.id)&&JSON.stringify(p.root.report).length<=4*1024*1024);
 check(Array.isArray(p.changes)&&p.changes.length===2);
 for(let i=0;i<2;i++){const c=p.changes[i];check(keys(c,'after|before|id')&&c.id===ids[i]);for(const r of [c.before,c.after])check(r===null||(keys(r,'id|value')&&r.id===c.id&&JSON.stringify(r).length<=4*1024*1024));check(JSON.stringify(c.before)!==JSON.stringify(c.after))}
 return p;
}
export function serialize(p){const b=enc.encode(JSON.stringify(validate(p)));check(b.length<=MAX,'SIZE');return b}
export async function verifyPayload(p){validate(p);check(await digest(fromHex(p.fit.hex))===p.fit.id,'FIT-HASH');return p}
export function settingStatus(p){validate(p);return p.changes.map(c=>Number(recognized(c.id,c.after))).join('')}
async function key(pass,salt){check(typeof pass==='string'&&[...pass].length>=12&&pass.length<=256,'PASSWORD');const m=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},m,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
export async function seal(p,pass){await verifyPayload(p);const b=serialize(p),h=new Uint8Array(HEADER);h.set(MAGIC);crypto.getRandomValues(h.subarray(8,24));crypto.getRandomValues(h.subarray(24));const k=await key(pass,h.subarray(8,24)),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv:h.subarray(24),additionalData:h,tagLength:128},k,b);return new Blob([h,cipher],{type:'application/octet-stream'})}
export async function unseal(blob,pass){check(blob instanceof Blob&&blob.size>HEADER+16&&blob.size<=MAX+HEADER+16,'SIZE');const h=new Uint8Array(await blob.slice(0,HEADER).arrayBuffer());check(MAGIC.every((x,i)=>h[i]===x),'FORMAT');const k=await key(pass,h.subarray(8,24));let b;try{b=await crypto.subtle.decrypt({name:'AES-GCM',iv:h.subarray(24),additionalData:h,tagLength:128},k,await blob.slice(HEADER).arrayBuffer())}catch{throw Error('AUTH')}return verifyPayload(JSON.parse(dec.decode(b)))}
