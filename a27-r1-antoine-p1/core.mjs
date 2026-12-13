import {expected} from './catalogue.mjs';
export const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
export async function inspectPack(buffer){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<13||buffer.byteLength>65_000_000)throw Error('Taille de bibliothèque invalide');
 const d=new DataView(buffer),v=new Uint8Array(buffer),decoder=new TextDecoder('utf-8',{fatal:true});
 if(decoder.decode(v.subarray(0,8))!=='CCVOICE1')throw Error('Format non reconnu');
 const n=d.getUint32(8,true),base=12+n;if(n<2||n>250000||base>=v.length)throw Error('Manifeste invalide');
 const m=JSON.parse(decoder.decode(v.subarray(12,base)));
 if(m.format!=='CCVOICE1'||m.profile!=='fr-CA-AntoineNeural'||m.sampleRate!==48000||m.encoding!=='WAV PCM16 mono'||!Array.isArray(m.clips)||m.clips.length!==expected.length)throw Error('Profil ou catalogue incorrect');
 let off=0;const clips=new Map();
 for(let i=0;i<expected.length;i++){
  const c=m.clips[i],e=expected[i];
  if(!c||c.id!==e.id||c.text!==e.text||c.offset!==off||!Number.isSafeInteger(c.bytes)||c.bytes<44||c.bytes>1000000||off+c.bytes>v.length-base||!(/^[0-9a-f]{64}$/).test(c.sha256))throw Error('Entrée invalide : '+e.id);
  const b=v.subarray(base+off,base+off+c.bytes),w=new DataView(b.buffer,b.byteOffset,b.byteLength);
  if(decoder.decode(b.subarray(0,4))!=='RIFF'||decoder.decode(b.subarray(8,16))!=='WAVEfmt '||w.getUint32(4,true)!==b.length-8||w.getUint16(20,true)!==1||w.getUint16(22,true)!==1||w.getUint32(24,true)!==48000||w.getUint16(34,true)!==16||decoder.decode(b.subarray(36,40))!=='data'||w.getUint32(40,true)!==b.length-44||((b.length-44)%2)!==0)throw Error('WAV invalide : '+e.id);
  if(await digest(b)!==c.sha256)throw Error('Empreinte incorrecte : '+e.id);
  clips.set(e.id,new Blob([b],{type:'audio/wav'}));off+=c.bytes;
 }
 if(base+off!==v.length)throw Error('Octets supplémentaires');
 return {clips,hash:await digest(buffer),count:clips.size,profile:m.profile};
}
