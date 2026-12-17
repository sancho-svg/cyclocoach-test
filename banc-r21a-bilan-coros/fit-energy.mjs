import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {readFIT} from '../fit.mjs';
import {classifyActivity} from '../activity.mjs';

async function sha(bytes){
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}

// Only after checkEnvelope. Keep all bytes including unsupported fields, except
// file creation time, device descriptor timestamps and dependent file CRC.
// The original is never mutated. This strict signature may miss other re-encodings.
function canonical(buffer){
 const bytes=new Uint8Array(buffer.slice(0,-2)),v=new DataView(bytes.buffer);
 const defs=new Map();let p=bytes[0],count=0,hasCompressed=false;
 while(p<bytes.length){
  if(++count>180000)throw Error('message-budget');
  const h=bytes[p++],compressed=!!(h&128),id=compressed?(h>>5)&3:h&15;
  if(!compressed&&(h&64)){
   p++;const le=bytes[p++]===0,g=v.getUint16(p,le);p+=2;
   let size=0,stamp=0,mask=null;
   for(let n=bytes[p++];n>0;n--){
    const f=bytes[p++],len=bytes[p++],t=bytes[p++];
    if(f===253)stamp=len;
    if((g===0&&f===4||g===23&&f===253)&&len===4&&t===134)mask=size;
    size+=len;
   }
   if(h&32)for(let n=bytes[p++];n>0;n--){size+=bytes[p+1];p+=3}
   defs.set(id,{size,stamp,mask});continue;
  }
  if(compressed)hasCompressed=true;
  const d=defs.get(id);
  if(!compressed&&d.mask!==null)bytes.fill(0,p+d.mask,p+d.mask+4);
  p+=d.size-(compressed?d.stamp:0);
 }
 if(p!==bytes.length)throw Error('bounds');
 return hasCompressed?new Uint8Array(buffer):bytes;
}

export async function inspectFit(input){
 if(!(input instanceof ArrayBuffer)||input.byteLength>8*1024*1024)throw Error('size');
 const b=input.slice(0);checkEnvelope(b);
 const mask=canonical(b),m=readFIT(b);
 const kind=classifyActivity(m).type;
 const sessions=m.filter(x=>x.global===18);
 if(kind==='unknown'||sessions.length!==1)throw Error('cycling-session');
 const s=sessions[0].fields;
 if(!Number.isSafeInteger(s[2])||s[2]<=0||!Number.isSafeInteger(s[7])||s[7]<=0)throw Error('time');
 const rows=m.filter(x=>x.global===20);
 if(!rows.length||rows.length>100000)throw Error('records');
 const start=(631065600+s[2])*1000;
 const [raw,signature]=await Promise.all([sha(b),sha(mask)]);
 return Object.freeze({raw,signature,start,elapsed:s[7],timer:s[8]??null,
   distanceCm:s[9]??null,kind,kcal:s[11]??null,count:rows.length});
}
