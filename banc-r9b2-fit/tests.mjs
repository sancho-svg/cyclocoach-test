import {appendStored,prepareSingleFIT,publicSummary} from './single.mjs';
import {directory,extract,crc32} from '../banc-r8b-sources/zip.mjs';
const name='r9-import/'+'a'.repeat(64)+'.fit',bytes=new Uint8Array([1,2,3,4]);
function stored(){
 const n=Uint8Array.from('old.fit',x=>x.charCodeAt(0)),b=new Uint8Array([9,8,7]),l=30+n.length+b.length,c=46+n.length,o=new Uint8Array(l+c+22),v=new DataView(o.buffer),s16=(p,x)=>v.setUint16(p,x,true),s32=(p,x)=>v.setUint32(p,x,true),crc=crc32(b);
 s32(0,0x04034b50);s16(4,20);s32(14,crc);s32(18,b.length);s32(22,b.length);s16(26,n.length);o.set(n,30);o.set(b,30+n.length);
 s32(l,0x02014b50);s16(l+4,20);s16(l+6,20);s32(l+16,crc);s32(l+20,b.length);s32(l+24,b.length);s16(l+28,n.length);o.set(n,l+46);s32(l+c,0x06054b50);s16(l+c+8,1);s16(l+c+10,1);s32(l+c+12,c);s32(l+c+16,l);return o.buffer;
}
export function runPureTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=f=>{try{f();return false}catch{return true}};
 check('Ajout ZIP sans modifier les anciennes entrées',()=>{let a=stored(),b=appendStored(a,name,bytes),x=directory(a),y=directory(b);return y.length===2&&JSON.stringify(x[0])===JSON.stringify(y[0])&&y[1].name===name&&new Uint8Array(a).slice(0,x[0].data+x[0].length).every((v,i)=>v===new Uint8Array(b)[i]);});
 check('Doublon de nom et chemin arbitraire refusés',()=>reject(()=>appendStored(appendStored(stored(),name,bytes),name,bytes))&&reject(()=>appendStored(stored(),'../a.fit',bytes)));
 check('ZIP tronqué ou FIT vide refusé',()=>reject(()=>appendStored(stored().slice(0,-1),name,bytes))&&reject(()=>appendStored(stored(),name,new Uint8Array(0))));
 check('Diagnostic sans candidat ni empreinte',()=>{let r=publicSummary({schema:'R9B2-single-fit-preview-v1',status:'already-represented',added:0,secret:name});return !JSON.stringify(r).includes(name)&&r.persisted===false&&r.activationAuthorized===false;});
 return checks;}
export async function runTests(){const checks=runPureTests(),check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 await check('CRC et octets des deux entrées inchangés',async()=>{let a=stored(),b=appendStored(a,name,bytes),r=directory(b);return (await extract(b,r[0])).join(',')==='9,8,7'&&(await extract(b,r[1])).join(',')===bytes.join(',');});
 await check('Annulation avant accès aux données',async()=>{try{await prepareSingleFIT(null,null,'2026-12-15',{active:()=>false});return false}catch(e){return String(e).includes('interrompu');}});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
