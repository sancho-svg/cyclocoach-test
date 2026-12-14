import {auditTrace,inspectGps} from './gps-audit.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {crc16} from '../banc-r4p18/historique/a22v3--a09--fit-bridge.mjs';
const ok=(x,m='Assertion non satisfaite')=>{if(!x)throw Error(m)};
const rows=({reverse=false,offset=0,length=1200}={})=>Array.from({length:201},(_,i)=>({time:i,distance:i*length/200,lat:48+(reverse?200-i:i)*length/200/111195,lon:2+offset}));
// Extend synthetic FIT record definition with standard position fields, preserving CRC.
function gpsFit({start=1165399200,reverse=false,offset=0,sub=7}={}){
 const b=new Uint8Array(qualifiedFixture({start,elapsed:200,sub})),v=new DataView(b.buffer),end=14+v.getUint32(4,true),definitionEnd=14+6+6*3;
 const body=[...b.slice(14,definitionEnd)];body[5]=8;body.push(0,4,0x85,1,4,0x85);
 let p=definitionEnd;for(let i=0;i<=200;i++){body.push(...b.slice(p,p+15));p+=15;const a=new Uint8Array(8),d=new DataView(a.buffer);d.setInt32(0,Math.round((48+(reverse?200-i:i)*6/111195)*2147483648/180),true);d.setInt32(4,Math.round((2+offset)*2147483648/180),true);body.push(...a);}
 body.push(...b.slice(p,end));const out=new Uint8Array(14+body.length+2),w=new DataView(out.buffer);out.set(b.slice(0,14));w.setUint32(4,body.length,true);w.setUint16(12,crc16(out.subarray(0,12)),true);out.set(body,14);w.setUint16(out.length-2,crc16(out.subarray(0,-2)),true);return out;
}
export async function runTests(){const checks=[];const test=async(name,f)=>{try{await f();checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 const audit=(r=rows(),l=1200)=>auditTrace(r,l).info;
 await test('Trace complète : aucun point manquant',()=>{const v=audit();ok(v.original.missingSamples===0&&v.retry.missingSamples===0&&v.firstGps.band==='exact'&&v.lastGps.band==='exact')});
 await test('Départ réel non nul : cause identifiée, pas de point inventé',()=>{const v=audit(rows().slice(1));ok(v.firstGps.band==='1-to-10m'&&v.firstGps.side==='above'&&!v.retry.startCovered)});
 await test('Dernier point avant la distance déclarée',()=>{const v=audit(rows().slice(0,-1));ok(v.lastGps.side==='below'&&v.lastGps.band==='1-to-10m'&&!v.retry.endCovered)});
 await test('Dernier point au-delà de la distance déclarée',()=>{const v=audit(rows().map((r,i)=>i===200?{...r,distance:1201}:r));ok(v.lastGps.side==='above'&&v.lastGps.band==='within-1m'&&v.rejects.outsideDeclaredDistance===1&&!v.retry.endCovered)});
 await test('Absence GPS et longueur hors périmètre distinguées',()=>{const v=audit(rows().map(r=>({...r,lat:null})));ok(!v.gpsPresent&&v.rejects.missingGps===200&&!v.retry.thresholdMet&&!audit(rows(),500).lengthAccepted)});
 await test('Distance non monotone : aucune réparation',()=>{const v=audit(rows().map((r,i)=>i===80?{...r,distance:0}:r));ok(v.nonMonotonic&&v.retry.missingSamples===201)});
 await test('Trous temporels, doublons et sauts GPS identifiés',()=>{ok(audit(rows().filter((_,i)=>i<50||i>80)).rejects.timeGap>0);ok(audit(rows().map((r,i)=>i===50?{...r,time:49}:r)).rejects.invalidOrDuplicateTime>0);ok(audit(rows().map((r,i)=>i===50?{...r,lat:50}:r)).rejects.gpsJump>0)});
 await test('Point partagé récupéré sans interpoler le trou',()=>{const v=audit(rows().map((r,i)=>i===50?{...r,lat:null}:r));ok(v.retry.missingSamples===1&&v.original.missingSamples===2&&v.retry.startCovered&&v.retry.endCovered)});
 await test('Distance et temps limites inchangés',()=>{const r=rows().map((r,i)=>({...r,time:i*11}));ok(audit(r).rejects.timeGap===200&&audit(r).retry.missingSamples===201)});
 await test('Deux FIT fictifs : diagnostic sans valeurs ni coordonnées',async()=>{const v=await inspectGps([gpsFit(),gpsFit({start:1165409200})]);ok(v.originalStatus==='similar-ordered-trace'&&v.retryStatus===v.originalStatus&&v.traces.length===2&&!v.routeEquivalenceProven&&!v.learningEligible&&!v.persisted&&Object.keys(v.traces[0]).sort().join(',')==='firstGps,firstUsable,gpsPresent,lastGps,lastUsable,lengthAccepted,nonMonotonic,original,rejects,retry')});
 await test('FIT sans GPS : diagnostic préservé',async()=>{const v=await inspectGps([new Uint8Array(qualifiedFixture({elapsed:200})),gpsFit({start:1165409200})]);ok(v.originalStatus==='insufficient-gps'&&v.retryStatus==='insufficient-gps'&&!v.traces[0].gpsPresent)});
 await test('CRC incorrect et interruption refusés',async()=>{const b=gpsFit();b[b.length-3]^=1;for(const f of [()=>inspectGps([b,gpsFit()]),()=>inspectGps([gpsFit(),gpsFit()],{active:()=>false})]){let refused=false;try{await f()}catch{refused=true}ok(refused)}});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
