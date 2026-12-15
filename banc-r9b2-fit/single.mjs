// R9B2: append one original FIT to a candidate ZIP, preserving previous local bytes.
import {directory,crc32,ZIP_LIMITS} from '../banc-r8b-sources/zip.mjs';
import {verify,hash} from '../banc-r8f2-stockage/storage.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {prepareRefresh,publicSummary as refreshSummary} from '../banc-r9b-actualisation/refresh.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
export function appendStored(raw,name,bytes){
 const rows=directory(raw),n=Uint8Array.from(name,x=>x.charCodeAt(0));
 check(/^r9-import\/[a-f0-9]{64}\.fit$/.test(name)&&!rows.some(r=>r.name===name),'Nom invalide ou dupliqué');
 check(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=ZIP_LIMITS.entry&&rows.length<ZIP_LIMITS.count,'FIT hors limites');
 const v=new DataView(raw),u16=p=>v.getUint16(p,true),u32=p=>v.getUint32(p,true),old=new Uint8Array(raw);
 let end=-1;for(let p=old.length-22;p>=Math.max(0,old.length-65557);p--)if(u32(p)===0x06054b50&&p+22+u16(p+20)===old.length){end=p;break;}
 check(end>=0,'Fin ZIP absente');
 const start=u32(end+16),cdSize=u32(end+12),localSize=30+n.length+bytes.length,centralSize=46+n.length,newStart=start+localSize,newEnd=newStart+cdSize+centralSize,total=old.length+localSize+centralSize;
 check(total<=ZIP_LIMITS.archive&&rows.reduce((s,r)=>s+r.length,0)+bytes.length<=ZIP_LIMITS.total,'Archive trop volumineuse');
 const out=new Uint8Array(total),w=new DataView(out.buffer),set16=(p,x)=>w.setUint16(p,x,true),set32=(p,x)=>w.setUint32(p,x,true),crc=crc32(bytes);
 out.set(old.subarray(0,start),0);
 set32(start,0x04034b50);set16(start+4,20);set16(start+12,0x21);set32(start+14,crc);set32(start+18,bytes.length);set32(start+22,bytes.length);set16(start+26,n.length);out.set(n,start+30);out.set(bytes,start+30+n.length);
 out.set(old.subarray(start,end),newStart);
 const c=newStart+cdSize;set32(c,0x02014b50);set16(c+4,20);set16(c+6,20);set16(c+14,0x21);set32(c+16,crc);set32(c+20,bytes.length);set32(c+24,bytes.length);set16(c+28,n.length);set32(c+42,start);out.set(n,c+46);
 out.set(old.subarray(end),newEnd);set16(newEnd+8,rows.length+1);set16(newEnd+10,rows.length+1);set32(newEnd+12,cdSize+centralSize);set32(newEnd+16,newStart);
 const result=directory(out.buffer);check(result.length===rows.length+1&&rows.every((r,i)=>JSON.stringify(r)===JSON.stringify(result[i]))&&result.at(-1).name===name,'ZIP généré divergent');return out.buffer;
}
export async function prepareSingleFIT(before,file,asOf,options={}){
 const active=options.active??(()=>true),guard=()=>check(active(),'Import interrompu');
 guard();await verify(before,{active});guard();
 check(file instanceof Blob&&file.size>=14&&file.size<=ZIP_LIMITS.entry,'FIT hors limites');
 const raw=await file.arrayBuffer();guard();checkEnvelope(raw);
 const id=await hash(raw);guard();const manifest=JSON.parse(before.index);
 if(manifest.activities.some(x=>x.primary.id===id||x.alternate?.id===id))return {schema:'R9B2-single-fit-preview-v1',status:'already-represented',added:0,originalPreserved:true,persisted:false,activationAuthorized:false};
 const zip=appendStored(await before.zip.arrayBuffer(),'r9-import/'+id+'.fit',new Uint8Array(raw));guard();
 const refresh=await prepareRefresh(before,new Blob([zip]),asOf,options);guard();
 check(refresh.summary.added===1&&JSON.parse(refresh.candidate.index).activities.some(x=>x.id===id&&x.primary.source==='coros'),'Ajout non unique');
 return {schema:'R9B2-single-fit-preview-v1',status:'candidate',added:1,refresh,originalPreserved:true,persisted:false,activationAuthorized:false};
}
export function publicSummary(r){return {schema:r.schema,status:r.status,added:r.added,originalPreserved:true,persisted:false,activationAuthorized:false,...(r.refresh?{refresh:refreshSummary(r.refresh)}:{})};}
