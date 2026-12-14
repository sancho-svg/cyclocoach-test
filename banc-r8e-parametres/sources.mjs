import {directory,extract,ZIP_LIMITS} from '../banc-r8b-sources/zip.mjs';
import {inspectDocument,LIMITS} from '../banc-r8a-inventaire/inventory.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {classifyActivity} from '../banc-r4p18/historique/a22v3--historique--activity.mjs';
import {missingDistanceKey,recordEvidence,verifyPairs} from '../banc-r8c2-preuves/evidence.mjs';
import {buildPlan} from '../banc-r8d-plan/plan.mjs';
import {auditSettings} from './settings.mjs';
const check=(x,m)=>{if(!x)throw Error(m)},int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
function hex(s){const out=new Uint8Array(s.length/2);for(let i=0;i<out.length;i++)out[i]=parseInt(s.slice(i*2,i*2+2),16);return out;}
export async function describe(bytes,{active=()=>true}={}){
 check(active(),'Interruption');const raw=bytes.slice().buffer;checkEnvelope(raw);
 const m=readFIT(raw),sessions=m.filter(x=>x.global===18),r=m.filter(x=>x.global===20);
 check(sessions.length===1&&r.length>0,'Session non qualifiable');const s=sessions[0].fields,kind=classifyActivity(m).type;
 // Full exact metadata candidate only; no fuzzy matches and no automatic association.
 const key=s[5]===2&&['road','indoor','virtual'].includes(kind)&&int(s[2],0,0x7fffffff)&&int(s[7],1000,86400000)&&int(s[8],1,s[7])&&int(s[9],0,300000000)&&int(s[6],0,254)?JSON.stringify([s[2],s[7],s[8],s[9],s[5],s[6],kind]):null;
 const power=r.filter(x=>int(x.fields[7],0,65534)).length,id=await hash(raw);check(active(),'Interruption');
 const reviewKey=key??missingDistanceKey(s,kind),evidence=reviewKey?await recordEvidence(r,{active}):null;
 return {id,key,reviewKey,evidence,kind,records:r.length,powerRecords:power,positivePower:r.filter(x=>int(x.fields[7],1,65534)).length};
}
function group(rows,key){const m=new Map();for(const r of rows){const k=r[key];if(k===null)continue;const a=m.get(k)??[];a.push(r);m.set(k,a);}return m;}
function counts(rows){
 const types={road:0,indoor:0,virtual:0,unknown:0},withPower={...types},withPositivePower={...types};
 let records=0,duplicates=0,missingKey=0;const seen=new Set();
 for(const r of rows){check(Object.hasOwn(types,r.kind),'Classification invalide');types[r.kind]++;if(r.powerRecords>0)withPower[r.kind]++;if(r.positivePower>0)withPositivePower[r.kind]++;records+=r.records;if(seen.has(r.id))duplicates++;seen.add(r.id);if(r.key===null)missingKey++;}
 return {files:rows.length,types,withPower,withPositivePower,records,duplicates,missingKey};
}
export function reconcile(a,b){
 const ca=counts(a),cb=counts(b),ai=group(a,'id'),bi=group(b,'id'),ak=group(a,'key'),bk=group(b,'key');
 const usedA=new Set(),usedB=new Set();let exact=0,metadataCandidates=0,ambiguous=0;
 for(const [id,x] of ai){const y=bi.get(id);if(x.length===1&&y?.length===1){exact++;usedA.add(x[0]);usedB.add(y[0]);}}
 for(const [k,x] of ak){const y=bk.get(k);if(!y)continue;
  if(x.length!==1||y.length!==1){ambiguous++;continue;}
  if(usedA.has(x[0])||usedB.has(y[0]))continue;
  metadataCandidates++;usedA.add(x[0]);usedB.add(y[0]);
 }
 return {schema:'R8B-source-reconciliation-v1',cyclocoach:ca,coros:cb,exactBinaryMatches:exact,metadataCandidates,ambiguousMetadataKeys:ambiguous,unmatchedCyclocoach:a.length-usedA.size,unmatchedCoros:b.length-usedB.size,automaticAssociations:0,mergeAuthorized:false,restoreAuthorized:false,powerTransferToRoadAuthorized:false,learningEligible:false,persisted:false};
}
export async function inspectSources(jsonFile,zipFile,{active=()=>true,progress=()=>{},inflate}={}){
 check(jsonFile&&int(jsonFile.size,1,LIMITS.archiveBytes)&&typeof jsonFile.text==='function'&&zipFile&&int(zipFile.size,22,ZIP_LIMITS.archive)&&typeof zipFile.arrayBuffer==='function','Deux archives valides requises');
 const guard=()=>check(active(),'Analyse interrompue');guard();const t=await jsonFile.text();guard();check(t.length<=LIMITS.archiveBytes,'JSON hors limites');let doc;try{doc=JSON.parse(t)}catch{throw Error('JSON non reconnu')}
 const inventory=await inspectDocument(doc,{active,progress:(i,n)=>progress('Sauvegarde : intégrité',i,n)});guard();
 check(inventory.counts.entries===inventory.counts.validUnique,'Sauvegarde : FIT invalides ou doublons, rapprochement refusé');
 const a=[];for(let i=0;i<doc.rides.length;i++){guard();a.push(await describe(hex(doc.rides[i].fit),{active}));progress('Sauvegarde : métadonnées',i+1,doc.rides.length);}
 const settings=doc.settings;doc=null;guard();const raw=await zipFile.arrayBuffer();guard();check(raw instanceof ArrayBuffer&&raw.byteLength===zipFile.size,'Taille ZIP incohérente');
 const all=directory(raw),files=all.filter(x=>!x.directory&&/\.fit$/i.test(x.name));check(files.length>0,'Aucun FIT dans le ZIP');const b=[];
 for(let i=0;i<all.length;i++){guard();const row=all[i],bytes=await extract(raw,row,{active,inflate});if(!row.directory&&/\.fit$/i.test(row.name))b.push(await describe(bytes,{active}));progress('Archive COROS',i+1,all.length);}
 guard();return {...reconcile(a,b),schema:'R8E-history-preview-v1',evidenceReview:verifyPairs(a,b),migrationPlan:buildPlan(a,b,settings).summary,zipOtherEntries:all.length-files.length,settings:inventory.settings,settingsAudit:auditSettings(settings),settingsValuesValidated:auditSettings(settings).settingsValuesValidated};
}
export const diagnostic=r=>r;
export const lines=r=>JSON.stringify(r,null,2)+'\nAudit local des paramètres et plan de migration. Identifiants historiques conservés. Les fichiers sources restent inchangés. Aucun transfert, aucune restauration, aucun apprentissage.';
