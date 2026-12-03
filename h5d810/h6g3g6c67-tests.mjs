import {rectangle,contains,reuseGeographic,prepareSmart} from './h6g3g6c67-geo.mjs';
import {mergeMissing} from './h6g3g6c64-pack.mjs';
const z=bbox=>({id:bbox.join(','),bbox}),big=z([48.9,-.1,49.2,.2]),small=z([49,0,49.02,.02]),other=z([49.3,0,49.4,.1]),overlap=z([49.1,0,49.3,.1]);
const plan=(...zones)=>({zones,gaps:[],segmentBreaks:0,radius:1000});
const raw={elements:[{type:'node',id:1,lat:49.01,lon:.01},{type:'node',id:2,lat:49.015,lon:.015},{type:'way',id:3,nodes:[1,2],tags:{highway:'residential'}}]};
const rec=(zone,r=raw)=>({zoneId:zone.id,raw:r,bytes:new TextEncoder().encode(JSON.stringify(r)).length,receivedAt:'2026-01-01T00:00:00Z'});
function store(records=[]){const m=new Map(records.map(r=>[r.zoneId,r]));let writes=0,reads=0;return {m,get writes(){return writes;},get reads(){return reads;},load:async p=>{reads++;return p.zones.map(z=>m.get(z.id)).filter(Boolean);},keys:async()=>[...m.keys()],commit:async(p,v)=>{const r=mergeMissing(p,p.zones.map(z=>m.get(z.id)).filter(Boolean),v);for(const x of r.add){m.set(x.zoneId,x);writes++;}return r;}};}
export async function runGeoTests(){const out=[],t=async(n,f)=>{try{if(!await f())throw Error('Résultat incorrect');out.push(['C67 · '+n,true]);}catch(e){out.push(['C67 · '+n,false,e.message]);}},no=()=>{throw Error('Appel interdit');},reject=async(f,s)=>{try{await f();return false;}catch(e){return e.message.includes(s);}};
await t('Rectangle canonique et limites',()=>rectangle(big.id).length===4&&rectangle('49,0,48,1')===null&&rectangle('49,0,50,181')===null&&rectangle('49,0,50,1,2')===null);
await t('Inclusion complète seulement',()=>contains(big.bbox,small.bbox)&&!contains(big.bbox,overlap.bbox)&&!contains(small.bbox,big.bbox));
await t('Exact : ni inventaire global ni écriture',async()=>{const s=store([rec(small)]);const r=await reuseGeographic(plan(small),{...s,keys:no,commit:no});return r.exact===1&&!r.missing.length;});
await t('Nouveau parcours inclus : copie locale',async()=>{const s=store([rec(big)]);const r=await reuseGeographic(plan(small),s);return r.geographic===1&&!r.missing.length&&s.writes===1&&s.m.get(small.id).sourceZoneId===big.id&&s.m.get(big.id).raw===raw;});
await t('Provenance et date source conservées',async()=>{const s=store([rec(big)]);await reuseGeographic(plan(small),s);return s.m.get(small.id).receivedAt===s.m.get(big.id).receivedAt;});
await t('Chevauchement partiel refusé',async()=>{const s=store([rec(big)]);const r=await reuseGeographic(plan(overlap),s);return r.missing.length===1&&s.writes===0;});
await t('Zone incluse mais aucune route dans le rectangle : refus',async()=>{const s=store([rec(big)]);const r=await reuseGeographic(plan(z([49.05,.05,49.06,.06])),s);return r.missing.length===1&&s.writes===0;});
await t('Source sans route refusée',async()=>{const s=store([rec(big,{elements:[]})]);return (await reuseGeographic(plan(small),s)).missing.length===1&&s.writes===0;});
await t('Source divergente : pas de copie',async()=>{const changed={elements:raw.elements.map(e=>e.id===1?{...e,lat:49.011}:e)},s=store([rec(big),rec(other,changed)]);const r=await reuseGeographic(plan(small,other),s);return r.missing.length===1&&s.writes===0;});
await t('Deuxième utilisation sans écriture',async()=>{const s=store([rec(big)]);await reuseGeographic(plan(small),s);const r=await reuseGeographic(plan(small),s);return r.exact===1&&r.geographic===0&&s.writes===1;});
await t('Préparation complète sans réseau ni consentement',async()=>{const s=store([rec(big)]);const r=await prepareSmart(plan(small),{...s,download:no});return r.geographic===1&&r.downloaded===0&&!r.needsConsent;});
await t('Sans consentement, zones manquantes signalées',async()=>{const s=store([rec(big)]);const r=await prepareSmart(plan(small,other),{...s,download:no});return r.geographic===1&&r.missing[0].id===other.id&&r.needsConsent;});
await t('Avec consentement, seulement la zone manquante',async()=>{const s=store([rec(big)]);let calls=[];const r=await prepareSmart(plan(small,other),{...s,consent:true,download:async q=>{calls.push(q.id);return rec(q);},pause:async()=>{}});return calls.join(';')===other.id&&r.downloaded===1&&r.coverage.complete===2;});
await t('Annulation avant écriture locale',async()=>{const s=store([rec(big)]);let n=0;return await reject(()=>reuseGeographic(plan(small),{...s,check:()=>{if(++n===5)throw Error('annulée');}}),'annulée')&&s.writes===0;});
await t('Annulation réseau conserve la copie locale',async()=>{const s=store([rec(big)]),c=new AbortController();return await reject(()=>prepareSmart(plan(small,other),{...s,consent:true,signal:c.signal,download:async q=>{c.abort();return rec(q);}}),'interrompue')&&s.m.has(small.id)&&!s.m.has(other.id);});
await t('Réponse réseau incohérente refusée',async()=>{const s=store();return await reject(()=>prepareSmart(plan(other),{...s,consent:true,download:async()=>rec(small)}),'incohérente')&&s.writes===0;});
return out;}
