// R8C: exact evidence on selected decoded record fields, not binary equality.
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
export const fields=Object.freeze([253,0,1,2,78,3,4,5,6,73,7,13]);
export function missingDistanceKey(s,kind){
 return kind==='indoor'&&s[9]==null&&s[5]===2&&int(s[2],0,0x7fffffff)&&int(s[7],1000,86400000)&&int(s[8],1,s[7])&&[5,6].includes(s[6])?JSON.stringify([s[2],s[7],s[8],null,s[5],s[6],kind]):null;
}
export async function recordEvidence(rows,{active=()=>true}={}){
 let last=-1,measurements=0,leadingEmpty=false;
 if(rows.length<2||rows.length>100000)return null;
 const projected=[];
 for(const {fields:f} of rows){
  if(!active())throw Error('Interruption');
  if(!int(f[253],0,0x7fffffff)||f[253]<=last)return null;last=f[253];
  if(fields.slice(1).some(k=>Number.isFinite(f[k])))measurements++;
  else if(projected.length===0)leadingEmpty=true;
  else return null;
  projected.push(fields.map(k=>f[k]??null));
 }
 if(measurements<2||measurements+(leadingEmpty?1:0)!==rows.length)return null;
 const b=new TextEncoder().encode(JSON.stringify(projected));
 const digest=await crypto.subtle.digest('SHA-256',b);if(!active())throw Error('Interruption');
 return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}
function groups(rows,key){const m=new Map();for(const r of rows){const k=r[key];if(typeof k!=='string'||!k)continue;const a=m.get(k)??[];a.push(r);m.set(k,a);}return m;}
export function verifyPairs(a,b){
 const ma=groups(a,'reviewKey'),mb=groups(b,'reviewKey'),ha=groups(a,'id'),hb=groups(b,'id'),ua=new Set(),ub=new Set();
 let exact=0,full=0,indoor=0,conflicts=0,ambiguous=0,missingEvidence=0;
 for(const [k,x] of ha){const y=hb.get(k);if(x.length===1&&y?.length===1){exact++;ua.add(x[0]);ub.add(y[0]);}}
 for(const [k,x] of ma){const y=mb.get(k);if(!y)continue;if(x.length!==1||y.length!==1){ambiguous++;continue;}const l=x[0],r=y[0];if(ua.has(l)||ub.has(r))continue;
  if(l.kind!==r.kind||l.records!==r.records){conflicts++;continue;}
  if(!l.evidence||!r.evidence){missingEvidence++;continue;}
  if(l.evidence!==r.evidence){conflicts++;continue;}
  if(l.key!==null&&r.key!==null)full++;
  else if(l.key===null&&r.key===null&&l.kind==='indoor'&&r.kind==='indoor')indoor++;
  else {conflicts++;continue;}
  ua.add(l);ub.add(r);
 }
 return {exactBinaryMatches:exact,fullMetadataAndRecordMatches:full,indoorMissingDistanceAndRecordMatches:indoor,confirmedEvidencePairs:exact+full+indoor,conflicts,ambiguous,missingEvidence,unmatchedCyclocoach:a.length-ua.size,unmatchedCoros:b.length-ub.size,selectedRecordFields:fields.length,automaticAssociations:0,mergeAuthorized:false};
}
