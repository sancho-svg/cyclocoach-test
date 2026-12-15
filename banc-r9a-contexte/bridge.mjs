import {inspectBundle,openExisting} from '../banc-r8o-derive/reader.mjs';
import {readCandidate} from '../banc-r8f2-stockage/storage.mjs';
import {sourceIdentity,buildContext} from './context.mjs';
export async function inspectContext(bundle,asOf,options={}){
 const source=sourceIdentity(bundle),r=await inspectBundle(bundle,options);
 if(options.active&&!options.active())throw Error('Interruption');
 if(!sourceIdentity(bundle).every((v,i)=>v===source[i]))throw Error('Source changée');
 return buildContext(r,source,asOf);
}
export async function inspectStoredContext(asOf,options={}){
 const db=await openExisting();let bundle;try{bundle=await readCandidate(db);}finally{db.close();}
 if(!bundle)throw Error('Archive R8F2 absente');
 return inspectContext(bundle,asOf,options);
}
