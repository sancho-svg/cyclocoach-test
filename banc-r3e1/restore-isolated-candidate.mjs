// Candidat local R3: ports fictifs exclusivement, aucune suppression ni activation.
import {openCombined} from '../banc-r3c6/combined.mjs';
import {restoreNew} from '../banc-r3c6/backup.mjs';
import {captureCatalogue} from '../banc-r3c6/catalogue.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),fail=m=>{throw Error(m)};
// Contrat des deux ports createExclusive: créer exclusivement une destination neuve,
// refuser si le nom existe, même vide; ne jamais rouvrir ni remplacer une base existante.
// Aucun adaptateur IndexedDB réel fourni dans ce lot.
export async function restoreIsolated({mode,plan,blob,pass,confirmed,backup,persistent,createDocumentExclusive,createBlocksExclusive,active=()=>true}){
 const id=plan?.id;
 if(mode!=='simulation'||typeof id!=='string'||! /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id)||plan.docName!=='cyclocoach.a21.test.r3c6-'+id||plan.blockName!=='cyclocoach.r3c6.test.'+id)fail('Plan fictif requis');
 if(confirmed!==true)fail('Confirmation requise');
 if(typeof createDocumentExclusive!=='function'||typeof createBlocksExclusive!=='function')fail('Création exclusive requise');
 const guard=()=>{if(!active())fail('Interruption')};guard();
 const preview=await openCombined(blob,pass,backup,active);
 let doc,blocks;
 // Aucune suppression en cas d'échec. Le coordinateur futur devra enregistrer
 // durablement l'intention et la quarantaine avant de rendre un résultat utilisable.
 const create=async()=>{guard();blocks=await createBlocksExclusive(plan.blockName);if(blocks?.name!==plan.blockName)fail('Destination blocs étrangère');const snap=await blocks.snapshot();if(snap.heads.length||snap.blocks.length)fail('Destination blocs non vide');return blocks};
 try{
  guard();doc=await createDocumentExclusive(plan.docName);if(doc?.name!==plan.docName)fail('Destination documentaire étrangère');
  if((await persistent.read(doc)).generation!==0)fail('Destination documentaire non vide');
  const token=await persistent.preview(doc,preview.documentBlob,pass);guard();await persistent.restore(doc,token.token,true);
  guard();if(preview.blockBlob)await restoreNew({blob:preview.blockBlob,pass,confirmed:true,create,discard:async()=>{},active});else await create();
  guard();const state=await persistent.read(doc),cat=await captureCatalogue(blocks);
  if(state.generation!==1||!same(state.state,preview.document())||!same(cat.manifest(),preview.manifest()))fail('Restauration commune divergente');
  guard();return Object.freeze({status:'verified-staging',doc,blocks,sourceGeneration:preview.generation,destinationGeneration:state.generation});
 }catch(e){try{if(doc)persistent.close(doc)}catch{}try{if(blocks)blocks.close()}catch{}throw e}
}
