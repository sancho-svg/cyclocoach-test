// Read-only R11H bridge: bibliographic discovery is never an input to sports decisions.
import {validateLibrary,readLibrary,REAL} from '../banc-r11a-recherche/library.mjs';
import {collectCandidates} from '../banc-r11e-evaluation/screening.mjs';
import {documentaryCatalog} from '../banc-r11g-science/documentary.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)};
export function libraryOverview(l,now){
 const cat=documentaryCatalog();
 const base={documentarySources:cat.sources.length,documentaryFamilies:cat.sheets.filter(x=>x.status==='documentary-preview').length,researchRequiredFamilies:cat.sheets.filter(x=>x.status==='research-required').length,scientificReviewCompleted:false,bibliographicMetadataExported:false,bibliographyUsedForDecision:false,activePrescription:false};
 if(l===null)return {...base,bibliographyStatus:'absent',bibliographicTopics:0,bibliographicCandidates:0,bibliographicConflicts:0};
 validateLibrary(l,now);const c=collectCandidates(l,now);
 return {...base,bibliographyStatus:'read',bibliographicTopics:l.pages.length,bibliographicCandidates:c.candidates.length,bibliographicConflicts:c.conflicts.length};
}
export function readExisting({active=()=>true,now=()=>Date.now()}={}){
 ck(active(),'Lecture interrompue');
 return new Promise((ok,no)=>{
  const req=indexedDB.open(REAL);let missing=false,blocked=false;
  req.onupgradeneeded=e=>{missing=e.oldVersion===0;req.transaction.abort()};
  req.onblocked=()=>{blocked=true;no(Error('Bibliothèque occupée'))};
  req.onerror=()=>{if(blocked)return;if(missing&&active())ok(null);else no(Error('Bibliothèque non lisible'))};
  req.onsuccess=async()=>{const db=req.result;try{if(blocked)return;db.onversionchange=()=>db.close();ck(active(),'Lecture interrompue');ck(db.version===1&&db.objectStoreNames.contains('library'),'Format de bibliothèque inconnu');const l=await readLibrary(db,now());ck(active(),'Lecture interrompue');ok(l)}catch(e){no(e)}finally{db.close()}};
 });
}
export async function inspectBibliography(options={}){
 try{const l=await readExisting(options);return libraryOverview(l,(options.now??Date.now)())}
 catch{const x=libraryOverview(null,(options.now??Date.now)());return {...x,bibliographyStatus:'unavailable',bibliographicTopics:null,bibliographicCandidates:null,bibliographicConflicts:null}}
}
export function describeOverview(x){
 const meta=x.bibliographyStatus==='read'?x.bibliographicCandidates+' référence(s) non évaluée(s) conservée(s), '+x.bibliographicTopics+' thème(s), '+x.bibliographicConflicts+' identité(s) contradictoire(s).':x.bibliographyStatus==='absent'?'Bibliothèque locale absente.':'Bibliothèque non lisible ; décision sportive inchangée.';
 return 'R11H — '+x.documentarySources+' sources documentaires, '+x.documentaryFamilies+' familles documentées, '+x.researchRequiredFamilies+' familles à documenter.\n'+meta+'\nLes métadonnées ne sont pas utilisées pour choisir une séance.';
}
