// R3C4: isolated staging only. No activation or cross-database atomic commit.
import {openCombined} from './combined.mjs';
import {restoreNew} from './backup.mjs';
import {captureCatalogue} from './catalogue.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),fail=m=>{throw Error(m)};
export async function restorePair({blob,pass,confirmed,backup,persistent,openBlocks,removeBlocks,removeDocument,active=()=>true,plan=null}){
 if(confirmed!==true)fail('Confirmation requise');
 const preview=await openCombined(blob,pass,backup,active);
 const docName=plan?.docName??'cyclocoach.a21.test.r3c4-'+crypto.randomUUID(),blockName=plan?.blockName??'cyclocoach.r3c4.test.'+crypto.randomUUID();
 if(plan&&(!/^cyclocoach\.a21\.test\.r3c6-[a-f0-9-]{36}$/.test(docName)||!/^cyclocoach\.r3c6\.test\.[a-f0-9-]{36}$/.test(blockName)))fail('Plan étranger interdit');
 let doc,blocks,docCreated=false,blockCreated=false;
 const guard=()=>{if(!active())fail('Interruption')};
 const create=async()=>{guard();blockCreated=true;blocks=await openBlocks(blockName);if(blocks.name!==blockName)fail('Destination blocs étrangère');return blocks};
 const discard=async name=>{if(name!==blockName)fail('Destination étrangère');await removeBlocks(name);blockCreated=false;blocks=null};
 try{guard();docCreated=true;doc=await persistent.open(docName);const before=await persistent.read(doc);if(before.generation!==0)fail('Destination documentaire occupée');
 const token=await persistent.preview(doc,preview.documentBlob,pass);guard();await persistent.restore(doc,token.token,true);
 guard();if(preview.blockBlob){await restoreNew({blob:preview.blockBlob,pass,confirmed:true,create,discard,active});}else await create();
 guard();const restored=await persistent.read(doc),cat=await captureCatalogue(blocks);if(restored.generation!==1||!same(restored.state,preview.document())||!same(cat.manifest(),preview.manifest()))fail('Restauration commune divergente');
 guard();return Object.freeze({doc,blocks,docName,blockName,sourceGeneration:preview.generation,destinationGeneration:restored.generation});
 }catch(error){const failures=[];if(doc)try{persistent.close(doc)}catch(e){failures.push(String(e))}if(blocks)try{blocks.close()}catch(e){failures.push(String(e))}if(docCreated)try{await removeDocument(docName)}catch(e){failures.push(String(e))}if(blockCreated)try{await removeBlocks(blockName)}catch(e){failures.push(String(e))}if(failures.length)throw Error('Restauration refusée ; nettoyage incomplet : '+failures.join('; '));throw error;}
}
