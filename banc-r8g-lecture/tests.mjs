import {coverage,sourceIndex,consume,inspectBundle} from './reader.mjs';
import {runTests as prior} from '../banc-r8f2-stockage/tests.mjs';
import {prepareBundle} from '../banc-r8f2-stockage/sources.mjs';
import {seal,hash} from '../banc-r8f2-stockage/storage.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
function stored(name,raw){
 const n=new TextEncoder().encode(name),b=new Uint8Array(raw),l=30+n.length+b.length,c=46+n.length,out=new Uint8Array(l+c+22),v=new DataView(out.buffer),u16=(p,x)=>v.setUint16(p,x,true),u32=(p,x)=>v.setUint32(p,x,true),crc=crc32(b);
 u32(0,0x04034b50);u16(4,20);u32(14,crc);u32(18,b.length);u32(22,b.length);u16(26,n.length);out.set(n,30);out.set(b,30+n.length);
 u32(l,0x02014b50);u16(l+4,20);u16(l+6,20);u32(l+16,crc);u32(l+20,b.length);u32(l+24,b.length);u16(l+28,n.length);out.set(n,l+46);u32(l+c,0x06054b50);u16(l+c+8,1);u16(l+c+10,1);u32(l+c+12,c);u32(l+c+16,l);return out.buffer;
}

const a='a'.repeat(64),b='b'.repeat(64),hex=x=>Array.from(new Uint8Array(x),n=>n.toString(16).padStart(2,'0')).join('');
export function runPureTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=f=>{try{f();return false}catch{return true}};
 check('Valeur zéro de cadence et puissance distinguée de l’absence',()=>{let x=coverage([{fields:{4:0,7:0}},{fields:{}}]);return x.records===2&&x.counts.cadence===1&&x.counts.power===1&&x.counts.positivePower===0});
 check('FC et GPS invalides exclus',()=>{let x=coverage([{fields:{3:0,0:2147483647,1:5}}]);return x.counts.heart===0&&x.counts.gps===0});
 check('Puissance positive recensée sans estimation',()=>coverage([{fields:{7:150}},{fields:{7:0}}]).counts.positivePower===1);
 check('Sources distinctes même pour une empreinte identique',()=>{let m=sourceIndex({activities:[{kind:'road',primary:{source:'cyclocoach',id:a},alternate:{source:'coros',id:a}}]});return consume(m.cyclocoach,a,'road').role==='primary'&&consume(m.coros,a,'road').role==='alternate'});
 check('Double lecture refusée',()=>{let m=new Map([[a,{kind:'road',role:'primary'}]]);consume(m,a,'road');return reject(()=>consume(m,a,'road'))});
 check('Classification divergente refusée',()=>reject(()=>consume(new Map([[b,{kind:'indoor',role:'primary'}]]),b,'road')));
 return checks;
}
export async function runBinaryTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=async f=>{try{await f();return false}catch{return true}};
 let bundle;const raw=qualifiedFixture({elapsed:20}),id=await hash(raw),doc={format:'CycloCoach',version:1,settings:[],rides:[{id,fit:hex(raw)}]};
 await check('Deux archives binaires vérifiées et une seule activité comptée',async()=>{bundle=await prepareBundle(new Blob([JSON.stringify(doc)]),new Blob([stored('test.fit',raw)]));const r=await inspectBundle(bundle);return r.read.primary===1&&r.read.alternate===1&&r.primary.road.records===21&&r.coros.road.records===21&&r.allFitIntegrityVerified});
 await check('FIT substitué même dans une archive rescellée refusé',async()=>{const bad={...doc,rides:[{id,fit:hex(qualifiedFixture({elapsed:21}))}]};const sealed=await seal(new Blob([JSON.stringify(bad)]),bundle.zip,JSON.parse(bundle.index));return reject(()=>inspectBundle(sealed));});
 await check('Archive altérée refusée avant analyse',()=>reject(()=>inspectBundle({...bundle,zip:new Blob(['altered'])})));
 await check('Annulation et absence de données privées dans le diagnostic',async()=>{let r=await inspectBundle(bundle);return !JSON.stringify(r).includes(id)&&r.readOnly&&!r.learningEligible&&await reject(()=>inspectBundle(bundle,{active:()=>false}));});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...runPureTests(),...await runBinaryTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
