import {intersection,uncovered,reuseUnion,prepareUnion} from './h6g3g6c68-geo.mjs';
import {mergeMissing} from './h6g3g6c64-pack.mjs';
const z=bbox=>({id:bbox.join(','),bbox}),target=z([49,0,49.02,.04]),left=z([48.99,-.01,49.03,.025]),right=z([48.99,.015,49.03,.05]),gap=z([48.99,.026,49.03,.05]),outer=z([49.1,0,49.2,.04]);
const plan=(...zones)=>({zones,gaps:[],segmentBreaks:0,radius:1000});
const node=(id,lon)=>({type:'node',id,lat:49.01,lon}),way=(id,nodes)=>({type:'way',id,nodes,tags:{highway:'residential'}}),rawL={elements:[node(1,.01),node(2,.02),way(4,[1,2])]},rawR={elements:[node(2,.02),node(3,.03),way(5,[2,3])]},rawG={elements:[node(6,.03),node(7,.035),way(8,[6,7])]};
const rec=(zone,raw,date='2026-01-01T00:00:00Z')=>({zoneId:zone.id,raw,bytes:new TextEncoder().encode(JSON.stringify(raw)).length,receivedAt:date});
const l=rec(left,rawL),r=rec(right,rawR,'2026-02-01T00:00:00Z');
function store(records=[]){const m=new Map(records.map(r=>[r.zoneId,r]));let writes=0;return {m,get writes(){return writes;},load:async p=>p.zones.map(z=>m.get(z.id)).filter(Boolean),keys:async()=>[...m.keys()],commit:async(p,v)=>{const a=mergeMissing(p,p.zones.map(z=>m.get(z.id)).filter(Boolean),v);for(const x of a.add){m.set(x.zoneId,x);writes++;}return a;}};}
export async function runUnionTests(){const out=[],t=async(n,f)=>{try{if(!await f())throw Error('Résultat incorrect');out.push(['C68 · '+n,true]);}catch(e){out.push(['C68 · '+n,false,e.message]);}},no=()=>{throw Error('Appel interdit');};
await t('Intersection et séparation',()=>intersection(left.bbox,right.bbox)[1]===.015&&intersection(left.bbox,outer.bbox)===null);
await t('Union de deux rectangles couvre tout',()=>uncovered(target.bbox,[left.bbox,right.bbox]).length===0);
await t('Un trou même étroit est détecté',()=>JSON.stringify(uncovered(target.bbox,[left.bbox,gap.bbox]))===JSON.stringify([[49,.025,49.02,.026]]));
await t('Deux rectangles jointifs couvrent tout',()=>uncovered(target.bbox,[left.bbox,[49,.025,49.02,.04]]).length===0);
await t('Coin manquant détecté',()=>uncovered(target.bbox,[[49,0,49.01,.04],[49.01,0,49.02,.02]]).length===1);
await t('Zone exacte : pas d’écriture',async()=>{const s=store([rec(target,rawL)]);const a=await reuseUnion(plan(target),{...s,keys:no,commit:no});return a.exact===1&&a.union===0;});
await t('Fusion complète et déduplication OSM',async()=>{const s=store([l,r]);const a=await reuseUnion(plan(target),s);return a.union===1&&a.missing.length===0&&s.m.get(target.id).raw.elements.length===5&&s.m.get(target.id).sourceZoneIds.length===2;});
await t('Date la plus ancienne et sources intactes',async()=>{const s=store([l,r]);await reuseUnion(plan(target),s);return s.m.get(target.id).receivedAt===l.receivedAt&&s.m.get(left.id)===l&&s.m.get(right.id)===r;});
await t('Trou : aucun enregistrement',async()=>{const s=store([l,rec(gap,rawG)]);const a=await reuseUnion(plan(target),s);return a.partial===1&&a.missing.length===1&&a.holes[0].rectangles.length===1&&s.writes===0;});
await t('Divergence entre sources : refus',async()=>{const s=store([l,rec(right,{elements:[node(2,.021),node(3,.03),way(5,[2,3])]})]);const a=await reuseUnion(plan(target),s);return a.union===0&&a.missing.length===1&&s.writes===0;});
await t('Source sans routes : refus',async()=>{const s=store([l,rec(right,{elements:[]})]);return (await reuseUnion(plan(target),s)).missing.length===1&&s.writes===0;});
await t('Réutilisation suivante sans copie supplémentaire',async()=>{const s=store([l,r]);await reuseUnion(plan(target),s);const a=await reuseUnion(plan(target),s);return a.exact===1&&a.union===0&&s.writes===1;});
await t('Union complète : aucun réseau',async()=>{const s=store([l,r]);const a=await prepareUnion(plan(target),{...s,download:no});return a.union===1&&a.downloaded===0&&!a.needsConsent;});
await t('Trou sans consentement : pas de réseau',async()=>{const s=store([l]);const a=await prepareUnion(plan(target),{...s,download:no});return a.needsConsent&&a.missing.length===1;});
await t('Téléchargement de la seule zone manquante',async()=>{const s=store([l,r]);let called=[];const a=await prepareUnion(plan(target,outer),{...s,consent:true,download:async q=>{called.push(q.id);return rec(q,rawL);},pause:async()=>{}});return a.union===1&&a.downloaded===1&&called.join()===outer.id;});
await t('Annulation avant fusion : pas de nouvelle écriture',async()=>{const s=store([l,r]);let n=0;try{await reuseUnion(plan(target),{...s,check:()=>{if(s.writes===0&&++n===11)throw Error('annulée');}});}catch(e){return e.message==='annulée'&&s.writes===0;}return false;});
return out;}
