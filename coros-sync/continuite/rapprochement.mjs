// Local comparisons for an already checked collection. No automatic import.
// A provider ID is meaningful only within one authorized account.
import {inspectFit} from '../../banc-r21a-bilan-coros/fit-energy.mjs';
import {recordEvidence} from '../../banc-r8c2-preuves/evidence.mjs';
import {readFIT} from '../../fit.mjs';
const validHash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const validId=s=>typeof s==='string'&&/^\d{1,32}$/.test(s);
const ok=v=>{if(!v)throw Error('invalid-input')};
export async function identity(bytes,provider=null){
 ok(provider===null||validId(provider));
 const fit=await inspectFit(bytes);
 const rows=readFIT(bytes).filter(m=>m.global===20);
 const evidence=await recordEvidence(rows);
 ok(fit.start>0&&fit.elapsed>0&&fit.elapsed<=86400000&&fit.timer>0&&fit.timer<=fit.elapsed);
 ok(Number.isSafeInteger(fit.distanceCm)&&fit.distanceCm>=0||fit.distanceCm===null&&fit.kind==='indoor');
 return Object.freeze({...fit,evidence,provider});
}
const overlaps=(a,b)=>a.start<b.start+b.elapsed&&b.start<a.start+a.elapsed;
const same=(a,b)=>['signature','kind','start','timer','elapsed','distanceCm','count','kcal','evidence'].every(k=>a[k]===b[k]);
const sane=x=>x&&validHash(x.signature)&&validHash(x.raw)&&(x.provider===null||validId(x.provider))&&
 Number.isSafeInteger(x.start)&&x.start>0&&Number.isSafeInteger(x.elapsed)&&x.elapsed>0&&
 Number.isSafeInteger(x.timer)&&x.timer>0&&x.timer<=x.elapsed&&Number.isSafeInteger(x.count)&&x.count>0&&
 ['road','indoor','virtual'].includes(x.kind)&&(x.evidence===null||validHash(x.evidence));
export function classify(local,candidate,now){
 ok(Array.isArray(local)&&local.every(sane)&&sane(candidate)&&Number.isSafeInteger(now));
 if(candidate.start+candidate.elapsed>now)return 'unfinished';
 const hits=local.filter(x=>x.raw===candidate.raw||candidate.provider!==null&&x.provider===candidate.provider||
  x.signature===candidate.signature||overlaps(x,candidate));
 if(!hits.length)return 'preview';
 if(hits.length!==1)return 'review';
 const row=hits[0];
 if(row.provider!==null&&candidate.provider!==null&&row.provider!==candidate.provider)return 'review';
 if(!same(row,candidate))return 'review';
 if(row.raw===candidate.raw)return 'exact';
 return row.evidence?'equivalent':'review';
}
// Validate membership of the inspected original in the R8F/R9J manifest.
// Supplied bytes are checked separately, never trust metadata alone.
export function matchCollection(manifest,row){
 ok(manifest?.schema==='R8F-private-manifest-v1'&&Array.isArray(manifest.activities)&&sane(row));
 const hits=manifest.activities.filter(a=>[a.primary?.id,a.alternate?.id].includes(row.raw));
 if(hits.length!==1||hits[0].kind!==row.kind)return false;
 try{
  const k=JSON.parse(hits[0].reviewKey);
  return Array.isArray(k)&&k.length===7&&(k[0]+631065600)*1000===row.start&&
   k[1]===row.elapsed&&k[2]===row.timer&&k[3]===row.distanceCm&&k[4]===2&&k[6]===row.kind;
 }catch{return false}
}
