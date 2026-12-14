// R4-P21: read-only global analysis of a selected synthetic snapshot.
import {fingerprint} from '../banc-r4p18/association.mjs';
import {inspectDurableAnalysis} from '../banc-r4p18/anchored-analysis.mjs';
import {createSelection} from '../banc-r4p20/selection.mjs';
const check=(x,m)=>{if(!x)throw Error(m)},copy=structuredClone;
const eq=async(a,b)=>await fingerprint(a)===await fingerprint(b);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export async function inspectSelected({mode,selectionPort,selectionExclusive,expected,args,key,active=()=>true}){
 check(mode==='simulation'&&hash(key)&&typeof active==='function','Analyse fictive requise');
 const guard=()=>check(active(),'Interruption');
 const e=copy(expected),a={...args,receipt:copy(args.receipt),plan:copy(args.plan),options:{...args.options,nextSources:copy(args.options.nextSources),review:copy(args.options.review),decisions:copy(args.options.decisions)},active:()=>active()&&(!args.active||args.active())};
 const s=createSelection({mode,port:{read:()=>selectionPort.read(),cas:()=>{throw Error('Lecture seule')}},exclusive:selectionExclusive});
 guard();const before=await s.verify({expected:e,args:a});check(before.selected&&before.proof,'Aucune destination sélectionnée');
 let r,t;
 try{
  guard();r=await a.ports.openRegistry('existing');t=await a.ports.openAnchor('existing');check(r.name===a.ports.names.registry&&t.name===a.ports.names.anchor,'Ports étrangers');
  const analysis=await a.ports.pairExclusive(async()=>{
   const anchor=before.proof.anchor;
   const readAnchor=async()=>{guard();check(await eq(await t.read(),{schema:'R4-P14-v1',catalogHead:anchor.catalogHead,status:'ready',token:anchor.token}),'Ancre divergente');return copy(anchor)};
   return inspectDurableAnalysis({mode,port:{read:()=>r.read(),cas:()=>{throw Error('Lecture seule')}},readSources:async()=>copy(a.options.nextSources),readAnchor,key,clock:null});
  });
  guard();check(await eq(before,await s.verify({expected:e,args:a})),'Sélection modifiée pendant analyse');guard();
  const body={schema:'R4-P21-v1',mode,selectionToken:e,selectionId:before.selected.id,selectionProofHash:before.proof.proofHash,analysis,scope:'checked-snapshot-only',activated:false,phaseAttributionAuthorized:false,officialScore:null,learningEligible:false};
  const proofHash=await fingerprint(body);guard();return {...body,proofHash};
 }finally{for(const p of [r,t])try{p?.close()}catch{}}
}
export async function verifySelected(result,options){const old=copy(result),fresh=await inspectSelected(options);check(await eq(old,fresh),'Analyse périmée ou altérée');return fresh}
