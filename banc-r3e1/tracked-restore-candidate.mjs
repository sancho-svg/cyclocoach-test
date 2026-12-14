// No activation, deletion, or automatic retry. Journal pending before first destination.
import {openCombined} from '../banc-r3c6/combined.mjs';
import {exclusive,makePlan,pending,transition} from '../banc-r3c6/recovery.mjs';
import {captureCatalogue} from '../banc-r3c6/catalogue.mjs';
import {restoreIsolated} from './restore-isolated-candidate.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),fail=m=>{throw Error(m)};
function validateRecord(s){if(s!==null){const p=pending({id:s.id,docName:s.docName,blockName:s.blockName});transition(null,null,p);if(s.status==='pending'){if(!same(s,p))fail('Journal invalide')}else if(!same(transition(p,p,s),s))fail('Journal invalide')}}
export async function restoreTrackedSafe({mode,journal,locks,blob,pass,confirmed,backup,persistent,createDocumentExclusive,createBlocksExclusive,active=()=>true,planFactory=makePlan}){
 if(mode!=='simulation'||confirmed!==true||typeof createDocumentExclusive!=='function'||typeof createBlocksExclusive!=='function')fail('Configuration fictive ou confirmation requise');
 return exclusive(locks,journal.name,async()=>{
  const guard=()=>{if(!active())fail('Interruption')};guard();if(await journal.read()!==null)fail('Journal déjà utilisé');
  const preview=await openCombined(blob,pass,backup,active),plan=planFactory(),stage=pending(plan);transition(null,null,stage);guard();await journal.cas(null,stage);
  let result;
  try{
   guard();result=await restoreIsolated({mode,plan,blob,pass,confirmed,backup,persistent,createDocumentExclusive,createBlocksExclusive,active});
   persistent.close(result.doc);result.blocks.close();result=null;guard();
   const ready={...stage,status:'ready',proof:{digest:preview.document().digest,manifest:preview.manifest()}};
   await journal.cas(stage,ready);return ready;
  }catch(e){
   if(result){try{persistent.close(result.doc)}catch{}try{result.blocks.close()}catch{}}
   // Uncertain journal writes are never treated as successful. A pending record is quarantined on next recovery.
   try{const actual=await journal.read();if(same(actual,stage))await journal.cas(stage,{...stage,status:'quarantined',proof:null})}catch{}
   throw e;
  }
 });
}
export async function recoverTrackedSafe({mode,journal,locks,persistent,openDocumentExisting,openBlocksExisting,active=()=>true}){
 if(mode!=='simulation'||typeof openDocumentExisting!=='function'||typeof openBlocksExisting!=='function')fail('Configuration fictive requise');
 return exclusive(locks,journal.name,async()=>{
  const guard=()=>{if(!active())fail('Interruption')};guard();const s=await journal.read();validateRecord(s);guard();if(!s||s.status==='quarantined')return s;
  const quarantine=async()=>{guard();const q={...s,status:'quarantined',proof:null};await journal.cas(s,q);return q};
  if(s.status==='pending')return quarantine();
  let doc,blocks,verified=false;
  try{doc=await openDocumentExisting(s.docName);blocks=await openBlocksExisting(s.blockName);const d=await persistent.read(doc),cat=await captureCatalogue(blocks);verified=d.generation===1&&d.state.digest===s.proof.digest&&same(cat.manifest(),s.proof.manifest)}catch{}finally{if(doc)try{persistent.close(doc)}catch{verified=false}if(blocks)try{blocks.close()}catch{verified=false}}
  guard();return verified?s:quarantine();
 });
}
