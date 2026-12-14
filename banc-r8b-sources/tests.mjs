import {directory,extract,crc32,inflateRaw} from './zip.mjs';
import {describe,reconcile,inspectSources} from './sources.mjs';
import {runTests as prior} from '../banc-r8a-inventaire/tests.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const hash=async b=>hex(await crypto.subtle.digest('SHA-256',b));
function stored(name,raw){
 const n=new TextEncoder().encode(name),b=new Uint8Array(raw),l=30+n.length+b.length,c=46+n.length,out=new Uint8Array(l+c+22),v=new DataView(out.buffer),u16=(p,x)=>v.setUint16(p,x,true),u32=(p,x)=>v.setUint32(p,x,true),crc=crc32(b);
 u32(0,0x04034b50);u16(4,20);u32(14,crc);u32(18,b.length);u32(22,b.length);u16(26,n.length);out.set(n,30);out.set(b,30+n.length);
 u32(l,0x02014b50);u16(l+4,20);u16(l+6,20);u32(l+16,crc);u32(l+20,b.length);u32(l+24,b.length);u16(l+28,n.length);out.set(n,l+46);u32(l+c,0x06054b50);u16(l+c+8,1);u16(l+c+10,1);u32(l+c+12,c);u32(l+c+16,l);return out.buffer;
}
const row=(id,key,kind='road',powerRecords=0)=>({id,key,kind,records:10,powerRecords,positivePower:powerRecords});
export async function runNewTests(){const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},rejects=async f=>{try{await f();return false}catch{return true}};
 const a=qualifiedFixture({elapsed:20}),b=qualifiedFixture({elapsed:20,sub:6}),z=stored('test.fit',a);
 await check('CRC32 standard',()=>crc32(new Uint8Array([49,50,51,52,53,54,55,56,57]))===0xcbf43926);
 await check('ZIP stocké : extraction et CRC',async()=>hex((await extract(z,directory(z)[0])).buffer)===hex(a));
 await check('ZIP altéré refusé',()=>rejects(async()=>{let x=z.slice(0),d=directory(x)[0];new Uint8Array(x)[d.data]^=1;await extract(x,d)}));
 await check('Traversée de chemin refusée',()=>rejects(()=>directory(stored('../a.fit',a))));
 await check('Répertoire tronqué refusé',()=>rejects(()=>directory(z.slice(0,-1))));
 await check('Métadonnées exactes, empreintes différentes : candidat seulement',()=>{let r=reconcile([row('a','x')],[row('b','x')]);return r.metadataCandidates===1&&!r.mergeAuthorized&&!r.automaticAssociations});
 await check('Empreintes identiques prioritaires',()=>{let r=reconcile([row('a','x')],[row('a','x')]);return r.exactBinaryMatches===1&&r.metadataCandidates===0});
 await check('Clé ambiguë : pas de rapprochement',()=>{let r=reconcile([row('a','x')],[row('b','x'),row('c','x')]);return r.ambiguousMetadataKeys===1&&r.metadataCandidates===0});
 await check('Clé manquante : pas de rapprochement',()=>reconcile([row('a',null)],[row('b',null)]).metadataCandidates===0);
 await check('Puissance séparée par type',()=>{let r=reconcile([],[row('a','x','road'),row('b','y','indoor',5)]);return r.coros.withPower.road===0&&r.coros.withPower.indoor===1&&!r.powerTransferToRoadAuthorized});
 await check('Classification FIT route et intérieur',async()=>{let x=await describe(new Uint8Array(a)),y=await describe(new Uint8Array(b));return x.kind==='road'&&y.kind==='indoor'&&x.key!==y.key});
 await check('Deux sources binaires : diagnostic sans empreinte ni données sportives',async()=>{let id=await hash(a),t=JSON.stringify({format:'CycloCoach',version:1,settings:[],rides:[{id,fit:hex(a),report:{secret:'PRIVE'}}]});let r=await inspectSources({size:t.length,text:async()=>t},{size:z.byteLength,arrayBuffer:async()=>z.slice(0)});let s=JSON.stringify(r);return r.exactBinaryMatches===1&&r.coros.files===1&&!s.includes(id)&&!s.includes('PRIVE')&&!r.restoreAuthorized});
 await check('Annulation avant ouverture',()=>rejects(()=>inspectSources({size:1,text:async()=>''},{size:22,arrayBuffer:async()=>new ArrayBuffer(22)},{active:()=>false})));
 return checks;}
export async function runTests(){const checks=[...(await prior()).checks,...await runNewTests()];try{const b=await inflateRaw(new Uint8Array([75,76,74,6,0]),3);checks.push({name:'Décompression DEFLATE native hors connexion',ok:hex(b.buffer)==='616263'});}catch(e){checks.push({name:'Décompression DEFLATE native hors connexion',ok:false,error:String(e)})}return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
