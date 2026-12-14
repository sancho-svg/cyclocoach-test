// Bounded classic ZIP reader, local only. No path extraction or filesystem writes.
const fail=m=>{throw Error(m)},check=(x,m)=>{if(!x)fail(m)};
export const ZIP_LIMITS=Object.freeze({archive:128*1024*1024,total:256*1024*1024,entry:16*1024*1024,count:2000});
const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
export function crc32(a){let c=0xffffffff;for(const b of a)c=table[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0}
export function directory(raw){
 check(raw instanceof ArrayBuffer&&raw.byteLength>=22&&raw.byteLength<=ZIP_LIMITS.archive,'Taille ZIP hors limites');
 const v=new DataView(raw),b=new Uint8Array(raw),u16=p=>v.getUint16(p,true),u32=p=>v.getUint32(p,true),n=b.length;
 let end=-1;for(let p=n-22;p>=Math.max(0,n-65557);p--)if(u32(p)===0x06054b50&&p+22+u16(p+20)===n){end=p;break}
 check(end>=0,'Fin ZIP absente');
 const count=u16(end+10),size=u32(end+12),start=u32(end+16);
 check(u16(end+4)===0&&u16(end+6)===0&&u16(end+8)===count&&count>0&&count<=ZIP_LIMITS.count&&start+size===end,'ZIP fractionné, ZIP64 ou répertoire invalide');
 let p=start,total=0;const rows=[],names=new Set(),ranges=[];
 for(let i=0;i<count;i++){
  check(p+46<=end&&u32(p)===0x02014b50,'Répertoire ZIP tronqué');
  const flag=u16(p+8),method=u16(p+10),crc=u32(p+16),compressed=u32(p+20),length=u32(p+24),nl=u16(p+28),xl=u16(p+30),cl=u16(p+32),offset=u32(p+42);
  check(p+46+nl+xl+cl<=end&&nl>0&&nl<=1024&&u16(p+34)===0&&(flag&~0x080e)===0&&[0,8].includes(method),'Entrée ZIP non prise en charge');
  const name=new TextDecoder('utf-8',{fatal:true}).decode(b.subarray(p+46,p+46+nl));
  check(name.length>0&&!name.includes('\\')&&!name.includes(':')&&!name.startsWith('/')&&name.split('/').every(s=>s!=='.'&&s!=='..')&&!/[\x00-\x1f]/.test(name)&&!names.has(name),'Nom ZIP invalide ou dupliqué');names.add(name);
  check(length<=ZIP_LIMITS.entry&&compressed<=ZIP_LIMITS.entry&&offset+30<=start&&u32(offset)===0x04034b50,'Entrée ZIP hors limites');
  const ln=u16(offset+26),lx=u16(offset+28),data=offset+30+ln+lx;
  check(data<=start&&data+compressed<=start&&u16(offset+6)===flag&&u16(offset+8)===method&&ln===nl&&b.subarray(offset+30,offset+30+ln).every((x,j)=>x===b[p+46+j]),'En-tête local ZIP divergent');
  if(!(flag&8))check(u32(offset+14)===crc&&u32(offset+18)===compressed&&u32(offset+22)===length,'Tailles ZIP divergentes');
  let stop=data+compressed;
  if(flag&8){if(stop+4<=start&&u32(stop)===0x08074b50)stop+=4;check(stop+12<=start&&u32(stop)===crc&&u32(stop+4)===compressed&&u32(stop+8)===length,'Descripteur ZIP divergent');stop+=12;}
  check(method!==0||compressed===length,'Entrée stockée incohérente');
  ranges.push([offset,stop]);total+=length;check(total<=ZIP_LIMITS.total,'Volume décompressé hors limites');
  const directory=name.endsWith('/');check(!directory||length===0,'Dossier ZIP non vide');
  rows.push({name,method,crc,compressed,length,data,directory});p+=46+nl+xl+cl;
 }
 check(p===end,'Répertoire ZIP incomplet');ranges.sort((a,b)=>a[0]-b[0]);check(ranges.every((r,i)=>!i||r[0]>=ranges[i-1][1]),'Entrées ZIP superposées');
 return rows;
}
export async function inflateRaw(bytes,expected,{active=()=>true}={}){
 check(typeof DecompressionStream==='function','Décompression locale indisponible');
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')),reader=stream.getReader(),out=new Uint8Array(expected);let pos=0,done=false;
 try{while(true){check(active(),'Analyse interrompue');const r=await reader.read();check(active(),'Analyse interrompue');if(r.done){done=true;break;}check(pos+r.value.length<=expected,'Décompression au-delà de la taille annoncée');out.set(r.value,pos);pos+=r.value.length;}check(pos===expected,'Taille décompressée incorrecte');return out;}
 finally{if(!done)try{await reader.cancel()}catch{}reader.releaseLock();}
}
export async function extract(raw,row,{active=()=>true,inflate=inflateRaw}={}){
 check(active(),'Analyse interrompue');const b=new Uint8Array(raw,row.data,row.compressed);
 const out=row.method===0?b.slice():await inflate(b,row.length,{active});check(active(),'Analyse interrompue');
 check(out instanceof Uint8Array&&out.length===row.length&&crc32(out)===row.crc,'CRC ZIP ou taille incorrecte');return out;
}
