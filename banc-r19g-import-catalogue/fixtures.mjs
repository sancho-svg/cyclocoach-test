// Entirely fictitious ZIP fixtures for Node and browser. Classic ZIP stored method.
import {crc32} from '../banc-r8b-sources/zip.mjs';
import {sealPack,verifyPack,SCHEMA} from '../banc-r19e-cartes-multizones/package.mjs';
import {PROFILE} from '../banc-r19e-cartes-multizones/policy.mjs';
const enc=new TextEncoder();
const hash=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
const u16=(v,p,x)=>v.setUint16(p,x,true),u32=(v,p,x)=>v.setUint32(p,x,true);
const joined=xs=>{const out=new Uint8Array(xs.reduce((n,x)=>n+x.length,0));let p=0;for(const x of xs){out.set(x,p);p+=x.length;}return out;};
export function zipFiles(files){
 const locals=[],centrals=[];let offset=0;
 for(const [name,data] of files){
  const n=enc.encode(name),b=typeof data==='string'?enc.encode(data):data,crc=crc32(b);
  const local=new Uint8Array(30+n.length),v=new DataView(local.buffer);
  u32(v,0,0x04034b50);u16(v,4,20);u16(v,6,0x800);u32(v,14,crc);u32(v,18,b.length);u32(v,22,b.length);u16(v,26,n.length);local.set(n,30);
  const central=new Uint8Array(46+n.length),w=new DataView(central.buffer);
  u32(w,0,0x02014b50);u16(w,4,20);u16(w,6,20);u16(w,8,0x800);u32(w,16,crc);u32(w,20,b.length);u32(w,24,b.length);u16(w,28,n.length);u32(w,42,offset);central.set(n,46);
  locals.push(local,b);centrals.push(central);offset+=local.length+b.length;
 }
 const cd=joined(centrals),end=new Uint8Array(22),v=new DataView(end.buffer);
 u32(v,0,0x06054b50);u16(v,8,files.length);u16(v,10,files.length);u32(v,12,cd.length);u32(v,16,offset);
 return joined([...locals,cd,end]).buffer;
}
export async function checksumFiles(files){
 const rows=[];for(const [n,b] of files)rows.push((await hash(typeof b==='string'?enc.encode(b):b))+'  '+n);
 return [...files,['SHA256SUMS.txt',rows.join('\n')+'\n']];
}
const N=(id,lat,lon,tags={})=>({type:'node',id,lat,lon,tags});
const W=(id,nodes,surface)=>({type:'way',id,nodes,tags:{highway:'residential',surface}});
const body=(id,bbox,elements)=>({schema:SCHEMA,profile:PROFILE,id,dataset:'fixture',snapshot:'2026-12-01T00:00:00Z',source:'Fictitious synthetic map',bbox,elements,elevations:[]});
const n1=N(1,46.5,-.5),n2=N(2,46.5,0),n3=N(3,46.5,.5),n4=N(4,46.5,1.5);
export const a=()=>body('zone-a',[46,-1,47,0],[n1,n2,W(101,[1,2],'asphalt')]);
export const b=()=>body('zone-b',[46,0,47,1],[n2,n3,W(102,[2,3],'concrete')]);
export const c=()=>body('zone-c',[46,1,47,2],[n3,n4,W(103,[3,4],'concrete')]);
export async function fixtureFiles(bodies=[a(),b()]){
 const entries=[],files=[];
 for(const body of bodies){const raw=await sealPack(body),v=await verifyPack(raw),path=body.id+'.ccmap.json';entries.push({...v.meta,path});files.push(['paquets/'+path,raw]);}
 const m={schema:'cyclocoach-map-catalog-v1',dataset:bodies[0].dataset,snapshot:bodies[0].snapshot,profile:PROFILE,selectionExhaustivenessProven:false,entries};
 return [['README.md','Synthetic test'],['paquets/manifest.json',JSON.stringify(m)],...files];
}
export async function fixtureBundle(bodies=[a(),b()]){return zipFiles(await checksumFiles(await fixtureFiles(bodies)));}
