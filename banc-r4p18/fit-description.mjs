// R4-P7 — experimental binary FIT qualification with unchanged historical modules.
// Only synthetic fixtures; descriptive measurements, not prescription adherence.
import {verifyAnalysisInput} from './analyse-input.mjs';
import {fingerprint} from './association.mjs';
import {createFitQualification} from './historique/a22v3--a11--fit-qualified-detail.mjs';
import {readFIT,records} from './historique/a22v3--historique--fit.mjs';
import {classifyActivity} from './historique/a22v3--historique--activity.mjs';
import * as performance from './historique/a22v3--historique--h6g3g6-core-sim6r-performance.mjs';
const require=(ok,msg)=>{if(!ok)throw Error(msg)};
const hex=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
const qualification=createFitQualification({mode:'simulation',readFIT,records,classifyActivity,...performance});
export async function describeLinkedFit(receipt,current){
 // Freeze caller snapshots before asynchronous checks; no I/O or access to a live registry.
 const r=structuredClone(receipt),c=structuredClone(current);
 await verifyAnalysisInput(r,c);
 let selected=null;
 for(const f of c.files){if(await hex(f.bytes)===r.binding.fileSha256){selected=f;break}}
 require(selected,'Original lié absent');
 const raw=selected.bytes.slice().buffer,report=qualification.analyze(raw,null);
 require(['road','indoor'].includes(report.activity),'Type non couvert par R4-P2');
 const metadata={kind:report.activity,start:report.startMs,end:report.startMs+report.elapsedSeconds*1000,source:'fixture-metadata'};
 require(await fingerprint(metadata)===r.binding.metadataHash,'Métadonnées déclarées différentes du FIT décodé');
 const body={schema:'R4-P7-v1',mode:'simulation',receiptHash:r.receiptHash,anchors:r.anchors,binding:r.binding,sourceSha256:await hex(raw),descriptiveFit:report,journalActiveSeconds:r.observation.activeSeconds,fitTimerSeconds:report.timerSeconds,timerDifferenceSeconds:report.timerSeconds-r.observation.activeSeconds,phaseAlignment:null,adherence:null,officialScore:null,learningEligible:false,activated:false};
 return {...body,descriptionHash:await fingerprint(body)};
}
