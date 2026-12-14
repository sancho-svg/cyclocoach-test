// R4-P22: reconstruct a synthetic analysis from durable ports and an independently retained seal.
import {fingerprint} from '../banc-r4p18/association.mjs';
import {stagingPorts} from '../banc-r4p18/idb-staging.mjs';
import {connectCatalogue} from '../banc-r4p18/integrated-catalog.mjs';
import {openSelectionPort} from '../banc-r4p20/idb-selection.mjs';
import {inspectSelected} from '../banc-r4p21/selected-analysis.mjs';
const check=(x,m)=>{if(!x)throw Error(m)},copy=structuredClone;
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join(',')===k.slice().sort().join(',');
export function encodeSources(s){return {sessions:copy(s.sessions),files:s.files.map(f=>({...copy(f),bytes:Array.from(f.bytes)}))}}
function decodeSources(s){check(exact(s,['sessions','files'])&&Array.isArray(s.sessions)&&s.sessions.length<=100&&Array.isArray(s.files)&&s.files.length<=100,'Sources fictives incompatibles');return {sessions:copy(s.sessions),files:s.files.map(f=>{check(exact(f,['id','metadata','bytes'])&&Array.isArray(f.bytes)&&f.bytes.length>0&&f.bytes.length<=1024*1024&&f.bytes.every(b=>Number.isInteger(b)&&b>=0&&b<=255),'Octets invalides');return {...copy(f),bytes:Uint8Array.from(f.bytes)}})}}
export async function makePacket(data){const body=copy(data);check(exact(body,['sourceId','targetId','selectionId','source','next','review','decisions','at','plan','receipt','selectionToken','key'])&&uuid(body.sourceId)&&uuid(body.targetId)&&uuid(body.selectionId)&&new Set([body.sourceId,body.targetId,body.selectionId]).size===3&&hash(body.key),'Contexte fictif incompatible');decodeSources(body.source);decodeSources(body.next);const p={schema:'R4-P22-v1',mode:'simulation',...body};return {...p,seal:await fingerprint(p)}}
export async function reopenAnalysis({factory,locks,packet,expectedSeal,active=()=>true}){
 const p=copy(packet);check(p?.schema==='R4-P22-v1'&&p.mode==='simulation'&&hash(expectedSeal)&&p.seal===expectedSeal,'Ancre indépendante requise');const {schema,mode,seal,...body}=p;check((await makePacket(body)).seal===seal,'Contexte altéré');check(active(),'Interruption');
 const sp=stagingPorts({factory,locks,id:p.sourceId}),ports=stagingPorts({factory,locks,id:p.targetId}),name='cyclocoach.r4.p20.fixture.selection.'+p.selectionId;
 let r,a,s;try{r=await sp.openRegistry('existing');a=await sp.openAnchor('existing');s=await openSelectionPort(factory,name,'existing');
 const ro=x=>({read:()=>x.read(),cas:()=>{throw Error('Lecture seule')}});
 const source=await connectCatalogue({mode,readSources:async()=>decodeSources(p.source),registryPort:ro(r),anchorPort:ro(a),exclusive:sp.pairExclusive});
 return await inspectSelected({mode,selectionPort:ro(s),selectionExclusive:fn=>locks.request(name,{mode:'exclusive'},fn),expected:p.selectionToken,key:p.key,active,args:{mode,id:p.targetId,receipt:p.receipt,plan:p.plan,options:{mode,source,review:p.review,nextSources:decodeSources(p.next),decisions:p.decisions,at:p.at,confirmed:true},ports,active}});
 }finally{for(const x of [r,a,s])try{x?.close()}catch{}}
}
