import {canonical,catalogueProof} from './proof.mjs';
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export const SETTINGS=Object.freeze(['profile','availability','history','athlete','wellness','weather','tracking','sessions','feelings','gridHistory','sessionLinks']);
export async function baseProof(c){
 if(!Array.isArray(c?.source)||c.source.length!==3||!c.source.every(hex))throw Error('SOURCE');
 const b=new TextEncoder().encode(JSON.stringify({version:1,base:c.source.slice(0,2)}));
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
}
export async function token(c){return {count:c.rows.length,proof:await catalogueProof(c),base:await baseProof(c)}}
export function parseToken(s){
 const m=/^([1-9][0-9]{0,4})\.([a-f0-9]{64})\.([a-f0-9]{64})$/.exec(s);
 if(!m||Number(m[1])>10000)return null;return {count:Number(m[1]),proof:m[2],base:m[3]}
}
export async function compareCatalogue(current,prior,makePrefix){
 const base=await baseProof(current);if(base!==prior.base)return {status:'BASE-ECART',plus:null};
 const n=current.rows.length;
 if(n<prior.count)return {status:'ANCIEN-PLUS-COURT',plus:null};
 const p=n===prior.count?current:await makePrefix(prior.count);
 if(await catalogueProof(p)!==prior.proof)return {status:'PREFIXE-ECART',plus:null};
 return {status:n===prior.count?'IDENTIQUE':'PREFIXE-OK',plus:n-prior.count};
}
export function rootDelta(archived,live,catalog){
 const guard=x=>{if(!x)throw Error('ROOT')};guard(Array.isArray(archived?.rides)&&Array.isArray(archived.settings)&&Array.isArray(live.ids)&&Array.isArray(live.settings));
 const a=new Set(archived.rides.map(r=>r.id)),b=new Set(live.ids);guard(a.size===archived.rides.length&&b.size===live.ids.length&&[...a,...b].every(hex));
 const represented=new Set(catalog.manifest.activities.flatMap(r=>[r.primary.id,...(r.alternate?[r.alternate.id]:[])]));
 const extra=[...b].filter(id=>!a.has(id)),missing=[...a].filter(id=>!b.has(id));
 const m=rows=>{const x=new Map(rows.map(r=>[r.id,r]));guard(x.size===rows.length&&[...x.keys()].every(k=>typeof k==='string'));return x};
 const x=m(archived.settings),y=m(live.settings),keys=new Set([...x.keys(),...y.keys()]);
 const changed=k=>canonical(x.get(k)??null)!==canonical(y.get(k)??null);
 return {extra,represented:extra.filter(id=>represented.has(id)).length,unrepresented:extra.filter(id=>!represented.has(id)).length,missing:missing.length,settings:SETTINGS.map(k=>Number(changed(k))).join(''),unknownSettings:[...keys].some(k=>!SETTINGS.includes(k)&&changed(k))};
}
