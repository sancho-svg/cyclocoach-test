// R3-C1: exhaustive snapshot of ONE isolated R3 database, not the whole application.
import {createBlockStore,blockKey} from './blocks.mjs';
const fail=m=>{throw Error(m)}, clone=structuredClone, same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const forbidden=()=>fail('Instantané en lecture seule');
export async function captureCatalogue(port){
 if(typeof port?.snapshot!=='function')fail('Port de capture transactionnelle requis');
 const snap=clone(await port.snapshot());
 if(!Array.isArray(snap?.heads)||!Array.isArray(snap?.blocks)||snap.heads.length>128||snap.blocks.length>8192)fail('Catalogue incompatible');
 const heads=new Map(),blocks=new Map(),expected=new Set();let bytes=0;
 for(const pair of snap.heads){if(!Array.isArray(pair)||pair.length!==2)fail('Entrée invalide');const [key,h]=pair;if(typeof key!=='string'||!h||h.series!==key||heads.has(key)||!['events','fit','gpx'].includes(h.kind)||h.mode!=='simulation'||!Number.isSafeInteger(h.count)||h.count<1||h.count>8192||h.kind!=='events'&&!h.seal)fail('Série incompatible ou incomplète');heads.set(key,h);for(let i=0;i<h.count;i++){if(expected.size>=8192)fail('Plafond blocs');expected.add(blockKey(key,i));}}
 for(const pair of snap.blocks){if(!Array.isArray(pair)||pair.length!==2)fail('Entrée invalide');const [key,b]=pair;if(!expected.has(key)||blocks.has(key)||!(b?.payload instanceof Uint8Array)||b.payload.length>262144)fail('Bloc orphelin, dupliqué ou invalide');bytes+=b.payload.length;if(bytes>20*1024*1024)fail('Plafond octets catalogue');blocks.set(key,b);}
 if(expected.size!==blocks.size)fail('Bloc absent');
 const frozen=Object.freeze({head:async k=>clone(heads.get(k)??null),block:async k=>clone(blocks.get(k)??null),append:forbidden,seal:forbidden});
 const store=createBlockStore({mode:'simulation',port:frozen});const manifest=[];
 for(const k of [...heads.keys()].sort()){const h=heads.get(k);const verified=await store.verify(k,h.kind);if(!same(verified.head,h))fail('Curseur divergent');manifest.push(clone(h));}
 // The manifest covers every head and every block in the captured transaction only.
 return Object.freeze({port:frozen,manifest:()=>clone(manifest),selection:()=>manifest.map(h=>({series:h.series,kind:h.kind})),blocks:blocks.size,bytes});
}
export function compareCatalogues(a,b){if(!same(a.manifest(),b.manifest())||a.blocks!==b.blocks||a.bytes!==b.bytes)fail('Catalogues divergents');return true;}
