import {sampleRoute,compareRoutes,inspectRoutes,diagnostic} from './routes.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {crc16} from '../banc-r4p18/historique/a22v3--a09--fit-bridge.mjs';
const ok=(x,m='Assertion non satisfaite')=>{if(!x)throw Error(m)};
const rows=({reverse=false,offset=0,length=1200}={})=>Array.from({length:201},(_,i)=>({time:i,distance:i*length/200,lat:48+(reverse?200-i:i)*length/200/111195,lon:2+offset}));
const trace=(r=rows(),length=1200)=>sampleRoute(r,length);
// Extend synthetic FIT record definition with standard position fields, preserving CRC.
function gpsFit({start=1165399200,reverse=false,offset=0,sub=7}={}){
 const b=new Uint8Array(qualifiedFixture({start,elapsed:200,sub})),v=new DataView(b.buffer),end=14+v.getUint32(4,true),definitionEnd=14+6+6*3;
 const body=[...b.slice(14,definitionEnd)];body[5]=8;body.push(0,4,0x85,1,4,0x85);
 let p=definitionEnd;for(let i=0;i<=200;i++){body.push(...b.slice(p,p+15));p+=15;const a=new Uint8Array(8),d=new DataView(a.buffer);d.setInt32(0,Math.round((48+(reverse?200-i:i)*6/111195)*2147483648/180),true);d.setInt32(4,Math.round((2+offset)*2147483648/180),true);body.push(...a);}
 body.push(...b.slice(p,end));const out=new Uint8Array(14+body.length+2),w=new DataView(out.buffer);out.set(b.slice(0,14));w.setUint32(4,body.length,true);w.setUint16(12,crc16(out.subarray(0,12)),true);out.set(body,14);w.setUint16(out.length-2,crc16(out.subarray(0,-2)),true);return out;
}
export async function runTests(){const checks=[];const test=async(name,f)=>{try{await f();checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 await test('Traces identiques dans le même sens',()=>ok(compareRoutes(trace(),trace()).sameDirectionCandidate));
 await test('Sens inverse distingué',()=>ok(compareRoutes(trace(),trace(rows({reverse:true}))).reverseDirectionCandidate));
 await test('Faible écart GPS toléré',()=>ok(compareRoutes(trace(),trace(rows({offset:.0001}))).sameDirectionCandidate));
 await test('Parcours parallèle éloigné non assimilé',()=>ok(compareRoutes(trace(),trace(rows({offset:.002}))).status==='no-match-at-pilot-threshold'));
 await test('Longueurs divergentes refusées',()=>ok(compareRoutes(trace(),trace(rows({length:1400}),1400)).status==='length-different'));
 await test('GPS manquant, trou long ou distance inversée',()=>{for(const r of [rows().map(x=>({...x,lat:null})),rows().filter((_,i)=>i<50||i>100),rows().map((x,i)=>i===80?{...x,distance:0}:x)])ok(compareRoutes(trace(),trace(r)).status==='insufficient-gps')});
 await test('Bornes manquantes et parcours court refusés',()=>{ok(compareRoutes(trace(),trace(rows().slice(1))).status==='insufficient-gps');ok(trace(rows(),500).coverage===0)});
 await test('Aller-retour symétrique : sens ambigu',()=>{const r=rows().map((x,i)=>({...x,lat:48+Math.min(i,200-i)*6/111195}));ok(compareRoutes(trace(r),trace(r)).status==='direction-ambiguous')});
 await test('Deux FIT GPS réels simulés, synthèse et sens cohérents',async()=>{const a=gpsFit(),b=gpsFit({start:1165409200}),v=await inspectRoutes([b,a]);ok(v.route.sameDirectionCandidate&&v.synthesis.comparison.common.length>0&&!v.route.routeEquivalenceProven&&!v.progressionProven&&!v.learningEligible)});
 await test('FIT sans GPS et type non route',async()=>{const a=new Uint8Array(qualifiedFixture({elapsed:200}));ok((await inspectRoutes([a,gpsFit({start:1165409200})])).route.status==='insufficient-gps');ok((await inspectRoutes([gpsFit(),gpsFit({start:1165409200,sub:6})])).route.status==='two-road-fits-required')});
 await test('Diagnostic sans coordonnées, valeurs ni empreinte',async()=>{const d=diagnostic(await inspectRoutes([gpsFit(),gpsFit({start:1165409200})]));ok(Object.keys(d).sort().join(',')==='allCrcVerified,comparisonAvailable,files,learningEligible,ok,persisted,progressionProven,reverseDirectionCandidate,routeEquivalenceProven,sameDirectionCandidate,status')});
 await test('CRC incorrect et interruption refusés',async()=>{const b=gpsFit();b[b.length-3]^=1;for(const f of [()=>inspectRoutes([b]),()=>inspectRoutes([gpsFit()],{active:()=>false})]){let refused=false;try{await f()}catch{refused=true}ok(refused)}});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
