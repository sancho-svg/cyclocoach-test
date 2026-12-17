import {crc16} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
// Tiny fictitious FIT, no GPS values or identifiers.
export function example({created=900000040,hr=123,cal=360,timer=1800000,sub=6,missing=false,start=900000000}={}){
 const b=[],put=(n,k)=>{for(let i=0;i<k;i++)b.push(n>>>(8*i)&255)};
 function msg(id,type,fields){
  b.push(64+id,0,0,type,0,fields.length);
  for(const [f,k] of fields)b.push(f,k,k===4?134:k===2?132:2);
  b.push(id);for(const [,k,v] of fields)put(v,k);
 }
 msg(0,0,[[4,4,created]]);
 msg(1,23,[[253,4,created]]);
 msg(2,20,[[253,4,start],[3,1,hr]]);
 msg(2,20,[[253,4,start+1],[3,1,hr+1]]);
 msg(3,18,[[2,4,start],[5,1,2],[6,1,sub],[7,4,2000000],[8,4,timer],...(missing?[]:[[9,4,1000000]]),[11,2,cal]]);
 const bytes=new Uint8Array(12+b.length+2),v=new DataView(bytes.buffer);
 bytes.set([12,32,0,0,0,0,0,0,46,70,73,84]);v.setUint32(4,b.length,true);bytes.set(b,12);
 v.setUint16(12+b.length,crc16(bytes.subarray(0,-2)),true);return bytes.buffer;
}
