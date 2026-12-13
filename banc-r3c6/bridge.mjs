// R3C2 — coherent read-only pair, isolated simulation. No migration or cross-base write.
import {captureCatalogue} from './catalogue.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),fail=m=>{throw Error(m)};
export async function capturePair({readDocument,validateDocument,port,active=()=>true}){
 if(!active())fail('Interruption');
 const first=structuredClone(await readDocument());
 if(!Number.isSafeInteger(first.generation)||first.generation<0)fail('Génération documentaire incompatible');
 await validateDocument(first.state);
 const catalogue=await captureCatalogue(port);
 const last=structuredClone(await readDocument());
 if(!active()||!same(first,last))fail('Document modifié pendant capture');
 // A21 generation is monotone on a stable authorized handle. The catalogue transaction lies between these reads.
 return Object.freeze({document:()=>structuredClone(first),catalogue});
}
