import {libraryOverview,describeOverview} from './bibliography.mjs';
import {emptyLibrary,savePage} from '../banc-r11a-recherche/library.mjs';
import {normalizeMetadata} from '../banc-r11a-recherche/research.mjs';
const now=Date.parse('2026-12-15T12:00:00Z');
const p=(topic,title='Synthetic only')=>({...normalizeMetadata({hitCount:1,resultList:{result:[{source:'MED',id:'123456',title,pubYear:'2017'}]}},2026),topic,personalDataIncludedInQuery:false});
const save=(l,page)=>savePage(l,{page,fetchedAt:now,expectedRevision:l.revision,explicit:true},now);
export function runBridgeTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 check('R11H : bibliothèque absente distincte du registre vide',()=>libraryOverview(null,now).bibliographyStatus==='absent'&&libraryOverview(emptyLibrary(),now).bibliographyStatus==='read');
 check('R11H : neuf sources documentaires, quatre familles et quatorze réservées',()=>{let x=libraryOverview(null,now);return x.documentarySources===9&&x.documentaryFamilies===4&&x.researchRequiredFamilies===14});
 check('R11H : dédoublonnage des thèmes dans le rapport',()=>{let l=save(save(emptyLibrary(),p('cadence')),p('masters')),r=libraryOverview(l,now);return r.bibliographicTopics===2&&r.bibliographicCandidates===1});
 check('R11H : identité contradictoire isolée',()=>{let l=save(save(emptyLibrary(),p('cadence')),p('masters','Other')),r=libraryOverview(l,now);return r.bibliographicConflicts===1&&r.bibliographicCandidates===0});
 check('R11H : aucun titre ni PMID dans le rapport',()=>{let r=libraryOverview(save(emptyLibrary(),p('cadence')),now),s=JSON.stringify(r);return !s.includes('Synthetic only')&&!s.includes('123456')&&!r.bibliographicMetadataExported});
 check('R11H : aucune promotion des résultats dans la décision',()=>{let r=libraryOverview(save(emptyLibrary(),p('cadence')),now);return !r.bibliographyUsedForDecision&&!r.scientificReviewCompleted&&!r.activePrescription});
 check('R11H : bibliothèque corrompue refusée',()=>reject(()=>libraryOverview({...emptyLibrary(),revision:-1},now)));
 check('R11H : distinction visible entre recherche et documentation',()=>describeOverview(libraryOverview(save(emptyLibrary(),p('cadence')),now)).includes('non évaluée')&&describeOverview(libraryOverview(null,now)).includes('absente'));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
