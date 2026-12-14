import {observedTrace,compareObserved,inspectArrival} from './arrival.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {crc16} from '../banc-r4p18/historique/a22v3--a09--fit-bridge.mjs';
const ok=(x,m='Assertion non satisfaite')=>{if(!x)throw Error(m)};
const rows=({reverse=false,offset=0,length=1200}={})=>Array.from({length:201},(_,i)=>({time:i,distance:i*length/200,lat:48+(reverse?200-i:i)*length/200/111195,lon:2+offset}));
// Extend synthetic FIT record definition with standard position fields, preserving CRC.
function gpsFit({start=1165399200,reverse=false,offset=0,sub=7,variant=0}={}){
 const b=new Uint8Array(qualifiedFixture({start,elapsed:200,sub,variant})),v=new DataView(b.buffer),end=14+v.getUint32(4,true),definitionEnd=14+6+6*3;
 const body=[...b.slice(14,definitionEnd)];body[5]=8;body.push(0,4,0x85,1,4,0x85);
 let p=definitionEnd;for(let i=0;i<=200;i++){body.push(...b.slice(p,p+15));p+=15;const a=new Uint8Array(8),d=new DataView(a.buffer);d.setInt32(0,Math.round((48+(reverse?200-i:i)*6/111195)*2147483648/180),true);d.setInt32(4,Math.round((2+offset)*2147483648/180),true);body.push(...a);}
 body.push(...b.slice(p,end));const out=new Uint8Array(14+body.length+2),w=new DataView(out.buffer);out.set(b.slice(0,14));w.setUint32(4,body.length,true);w.setUint16(12,crc16(out.subarray(0,12)),true);out.set(body,14);w.setUint16(out.length-2,crc16(out.subarray(0,-2)),true);return out;
}
export async function runTests(){const checks=[];const test=async(name,f)=>{try{await f();checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 const t=(r=rows(),l=1200)=>observedTrace(r,l);
 await test('Concordance exacte inchangée',()=>ok(compareObserved(t(),t()).sameDirectionCandidate));
 await test('Arrivée réelle à six mètres : aucun échantillon ajouté',()=>{const a=t(rows().slice(0,-1));ok(a.endpointMode==='observed-shortfall'&&a.samples[200]===null&&a.samples.filter(Boolean).length===200&&compareObserved(a,a).sameDirectionCandidate)});
 await test('Arrivée à dix mètres admise, au-delà refusée',()=>{ok(t(rows().slice(0,-1),1204).endpointMode==='observed-shortfall');ok(t(rows().slice(0,-1),1204.01).endpointMode==='unavailable')});
 await test('Départ absent : pas de tolérance',()=>ok(compareObserved(t(rows().slice(1)),t()).status==='insufficient-gps'));
 await test('Couverture insuffisante : pas de tolérance',()=>ok(compareObserved(t(rows().filter((_,i)=>i<20||i>190)),t()).status==='insufficient-gps'));
 await test('Coordonnées finales incompatibles refusées',()=>{const r=rows().slice(0,-1).map((x,i)=>i===199?{...x,lat:50}:x);ok(t(r).endpointMode==='unavailable')});
 await test('Distance non monotone refusée',()=>ok(t(rows().map((x,i)=>i===100?{...x,distance:0}:x)).endpointMode==='unavailable'));
 await test('Sens inverse distingué malgré deux arrivées courtes',()=>ok(compareObserved(t(rows().slice(0,-1)),t(rows({reverse:true}).slice(0,-1))).reverseDirectionCandidate));
 await test('Deux tracés éloignés non assimilés',()=>ok(compareObserved(t(rows().slice(0,-1)),t(rows({offset:.002}).slice(0,-1))).status==='no-match-at-pilot-threshold'));
 await test('Deux FIT avec écart déclaré de six mètres',async()=>{const v=await inspectArrival([gpsFit({variant:600}),gpsFit({start:1165409200,variant:600})]);ok(v.originalStatus==='insufficient-gps'&&v.sameDirectionCandidate&&v.traces.every(x=>x.endpointMode==='observed-shortfall'&&x.missingSamples===1)&&!v.routeEquivalenceProven&&!v.learningEligible&&!v.progressionProven&&!v.persisted)});
 await test('Diagnostic sans coordonnées ni empreinte',async()=>{const v=await inspectArrival([gpsFit(),gpsFit({start:1165409200})]);ok(Object.keys(v.traces[0]).sort().join(',')==='endpointMode,missingSamples,thresholdMet'&&Object.keys(v).sort().join(',')==='allCrcVerified,comparisonAvailable,files,learningEligible,ok,originalStatus,persisted,progressionProven,reverseDirectionCandidate,routeEquivalenceProven,sameDirectionCandidate,status,traces')});
 await test('CRC incorrect et interruption refusés',async()=>{const b=gpsFit();b[b.length-3]^=1;for(const f of [()=>inspectArrival([b,gpsFit()]),()=>inspectArrival([gpsFit(),gpsFit()],{active:()=>false})]){let refused=false;try{await f()}catch{refused=true}ok(refused)}});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
