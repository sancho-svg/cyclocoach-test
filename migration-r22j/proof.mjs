// R22I: catalogue identity only; no source identifiers exposed as diagnostic.
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export async function catalogueProof(catalog){
 if(!Array.isArray(catalog?.source)||catalog.source.length!==3||!catalog.source.every(hex)||!Array.isArray(catalog.rows)||catalog.rows.length<1)throw Error('CATALOGUE');
 const raw=new TextEncoder().encode(JSON.stringify({version:1,source:catalog.source,count:catalog.rows.length}));
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('');
}
export function canonical(value){
 const normalized=JSON.parse(JSON.stringify(value));
 const sort=x=>Array.isArray(x)?x.map(sort):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,sort(x[k])])):x;
 return JSON.stringify(sort(normalized));
}
export function compareRoot(archived,live){
 if(!Array.isArray(archived?.rides)||!Array.isArray(archived.settings)||!Array.isArray(live?.rides)||!Array.isArray(live.settings))throw Error('ROOT');
 const a=new Map(archived.rides.map(r=>[r.id,r])),b=new Map(live.rides.map(r=>[r.id,r]));
 if(a.size!==archived.rides.length||b.size!==live.rides.length||[...a.keys(),...b.keys()].some(x=>!hex(x)))throw Error('ROOT');
 const settings=rows=>{const m=new Map(rows.map(r=>[r.id,r]));if(m.size!==rows.length)throw Error('ROOT');return canonical([...m.entries()].sort((a,b)=>a[0].localeCompare(b[0])))};
 const extra=[...b.keys()].some(x=>!a.has(x)),missing=[...a.keys()].some(x=>!b.has(x));
 const differentSettings=settings(archived.settings)!==settings(live.settings);
 const differentReports=[...b].some(([id,r])=>a.has(id)&&canonical(a.get(id).report??null)!==canonical(r.report??null));
 return [extra,missing,differentSettings,differentReports].map(Number).join('');
}
