// R22Q: bounded authenticated chunks, fixed ordering, no plaintext download.
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true}),MAGIC=enc.encode('CCAI22Q1'),CHUNK=4*1024**2,HEADER=40,MAX=256*1024**2,MAX_ITEM=65_000_000;
const ck=(x,m='FORMAT')=>{if(!x)throw Error(m)},hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
export async function fingerprint(b,active=()=>true){
 ck(b instanceof Blob&&b.size<=MAX,'SIZE');const hashes=[];
 for(let i=0;i<b.size;i+=CHUNK){ck(active(),'INTERRUPTED');hashes.push(await sha(await b.slice(i,i+CHUNK).arrayBuffer()))}
 return sha(enc.encode(JSON.stringify({version:1,size:b.size,hashes})));
}
const json=b=>new Blob([JSON.stringify(b)],{type:'application/json'});
export {json};
const kinds=new Set(['candidate-report','candidate-settings','alternate-fit','gpx','voice','legacy','terrain-report','terrain-trace']);
const keyOK=s=>typeof s==='string'&&s.length>0&&s.length<=256&&!/[\x00-\x1f]/.test(s);
function shape(m){
 ck(m?.schema==='R22Q-supplement-v1'&&Array.isArray(m.entries)&&m.entries.length>0&&m.entries.length<=1200&&m.source&&hex(m.source.base)&&hex(m.source.proof)&&Number.isSafeInteger(m.source.count)&&m.source.count>=1&&m.source.count<=10000);
 ck(m.alternate&&hex(m.alternate.id)&&hex(m.alternate.primary)&&hex(m.alternate.match)&&Array.isArray(m.exact)&&m.exact.every(hex)&&new Set(m.exact).size===m.exact.length&&!m.exact.includes(m.alternate.id));
 const seen=new Set();let sum=0;
 for(const e of m.entries){ck(kinds.has(e.kind)&&keyOK(e.key)&&Number.isSafeInteger(e.size)&&e.size>0&&e.size<=MAX_ITEM&&hex(e.digest));const id=e.kind+'\0'+e.key;ck(!seen.has(id));seen.add(id);sum+=e.size;ck(sum<=MAX,'SIZE');if(e.kind==='gpx')ck(e.meta&&typeof e.meta.name==='string'&&e.meta.name.length<=1024&&(e.meta.created===null||typeof e.meta.created==='string'));else ck(e.meta===null)}
 return sum;
}
export async function pack(base,parts,{active=()=>true}={}){
 const entries=[];for(const p of parts){ck(active(),'INTERRUPTED');ck(p.blob instanceof Blob&&p.blob.size>0&&p.blob.size<=MAX_ITEM,'SIZE');entries.push({kind:p.kind,key:p.key,size:p.blob.size,digest:await fingerprint(p.blob,active),meta:p.meta??null})}
 const m={schema:'R22Q-supplement-v1',source:base.source,alternate:base.alternate,exact:base.exact,entries};shape(m);
 const raw=enc.encode(JSON.stringify(m));ck(raw.length>0&&raw.length<=2*1024**2,'SIZE');const h=new Uint8Array(4);new DataView(h.buffer).setUint32(0,raw.length,true);const b=new Blob([h,raw,...parts.map(p=>p.blob)]);ck(b.size<=MAX,'SIZE');return b;
}
export async function unpack(b,{active=()=>true}={}){
 ck(b instanceof Blob&&b.size>4&&b.size<=MAX,'SIZE');const n=new DataView(await b.slice(0,4).arrayBuffer()).getUint32(0,true);ck(n>0&&n<=2*1024**2&&4+n<b.size);
 const m=JSON.parse(dec.decode(await b.slice(4,4+n).arrayBuffer()));ck(shape(m)+4+n===b.size);
 let pos=4+n;const entries=[];for(const e of m.entries){ck(active(),'INTERRUPTED');const part=b.slice(pos,pos+e.size);pos+=e.size;ck(await fingerprint(part,active)===e.digest,'INTEGRITY');entries.push({...e,blob:part})}
 return {...m,entries};
}
async function key(pass,salt){ck(typeof pass==='string'&&[...pass].length>=12&&pass.length<=256,'PASSWORD');const m=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},m,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
function parameters(h,i){const iv=new Uint8Array(12),aad=new Uint8Array(HEADER+4);iv.set(h.subarray(24,32));new DataView(iv.buffer).setUint32(8,i,false);aad.set(h);new DataView(aad.buffer).setUint32(HEADER,i,false);return {name:'AES-GCM',iv,additionalData:aad,tagLength:128}}
export async function seal(b,pass,{active=()=>true,progress=()=>{}}={}){
 ck(b instanceof Blob&&b.size>0&&b.size<=MAX,'SIZE');const h=new Uint8Array(HEADER);h.set(MAGIC);crypto.getRandomValues(h.subarray(8,24));crypto.getRandomValues(h.subarray(24,32));const d=new DataView(h.buffer);d.setUint32(32,b.size,true);d.setUint32(36,CHUNK,true);
 const k=await key(pass,h.subarray(8,24)),parts=[h];let i=0;
 for(let p=0;p<b.size;p+=CHUNK,i++){ck(active(),'INTERRUPTED');parts.push(await crypto.subtle.encrypt(parameters(h,i),k,await b.slice(p,p+CHUNK).arrayBuffer()));progress(Math.min(p+CHUNK,b.size),b.size)}
 ck(active(),'INTERRUPTED');return new Blob(parts,{type:'application/octet-stream'});
}
export async function unseal(b,pass,{active=()=>true,progress=()=>{}}={}){
 ck(b instanceof Blob&&b.size>HEADER+16&&b.size<=MAX+HEADER+Math.ceil(MAX/CHUNK)*16,'SIZE');const h=new Uint8Array(await b.slice(0,HEADER).arrayBuffer()),d=new DataView(h.buffer);
 ck(MAGIC.every((v,i)=>h[i]===v));const n=d.getUint32(32,true);ck(n>0&&n<=MAX&&d.getUint32(36,true)===CHUNK&&b.size===HEADER+n+Math.ceil(n/CHUNK)*16);
 const k=await key(pass,h.subarray(8,24)),parts=[];let offset=HEADER;
 for(let p=0,i=0;p<n;p+=CHUNK,i++){ck(active(),'INTERRUPTED');const len=Math.min(CHUNK,n-p);let bytes;try{bytes=await crypto.subtle.decrypt(parameters(h,i),k,await b.slice(offset,offset+len+16).arrayBuffer())}catch{throw Error('AUTH')}parts.push(bytes);offset+=len+16;progress(Math.min(p+len,n),n)}
 ck(active(),'INTERRUPTED');return new Blob(parts);
}
