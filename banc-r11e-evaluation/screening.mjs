// R11E — structured screening of human-entered evidence notes, not automated scientific review.
import {validateLibrary} from '../banc-r11a-recherche/library.mjs';
import {TOPICS} from '../banc-r11a-recherche/research.mjs';
const ck=(ok,msg)=>{if(!ok)throw Error(msg)};
const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===k;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const enums=Object.freeze({
 access:['title-only','abstract','full-text'],
 integrity:['unknown','no-notice-found','corrected','retracted','expression-of-concern'],
 design:['unknown','systematic-review','randomized-trial','nonrandomized-study','observational','consensus','other'],
 population:['unknown','adult-cyclists','masters-cyclists','other-athletes','other'],
 relevance:['unknown','direct','indirect','not-relevant'],
 methods:['unknown','limitations','adequate-for-question','serious-limitations'],
 outcome:['unknown','positive','neutral','negative','mixed','not-reported'],
 applicability:['unknown','potential','limited','not-applicable']
});
const noteOK=s=>typeof s==='string'&&s===s.trim()&&s.length>0&&s.length<=1200&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f<>]/.test(s);
const validTime=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
function identity(r){return JSON.stringify([r.pmid,r.title,r.year,r.url])}
export function collectCandidates(l,now){
 validateLibrary(l,now);
 const found=new Map(),conflicts=new Set();
 for(const snap of l.pages)for(const r of snap.page.records){
  const old=found.get(r.pmid);
  if(old&&identity(old.reference)!==identity(r))conflicts.add(r.pmid);
  if(!old)found.set(r.pmid,{reference:{...r},topics:[snap.page.topic]});
  else if(!old.topics.includes(snap.page.topic))old.topics.push(snap.page.topic);
 }
 return {candidates:[...found.values()].filter(x=>!conflicts.has(x.reference.pmid)).sort((a,b)=>a.reference.pmid.localeCompare(b.reference.pmid)),conflicts:[...conflicts].sort(),metadataOnly:true,activePrescription:false};
}
export function assess(l,n,now){
 ck(validTime(now),'Horloge invalide');
 const index=collectCandidates(l,now);
 ck(keys(n,'access|applicability|design|explicit|identity|integrity|methods|outcome|pmid|population|relevance|reviewedAt|reviewer|summary|topic|uncertainty')&&n.explicit===true&&n.reviewer==='manual-declaration'&&validTime(n.reviewedAt)&&n.reviewedAt<=now&&typeof n.topic==='string'&&own(TOPICS,n.topic),'Déclaration invalide');
 for(const [k,v] of Object.entries(enums))ck(v.includes(n[k]),'Valeur de lecture invalide : '+k);
 ck(noteOK(n.summary)&&noteOK(n.uncertainty),'Résumé et limites nécessaires');
 const candidate=index.candidates.find(x=>x.reference.pmid===n.pmid);
 ck(candidate&&candidate.topics.includes(n.topic)&&n.identity===identity(candidate.reference),'Référence absente, modifiée ou contradictoire');
 // Status is an explicit triage state, not a GRADE rating or study quality conclusion.
 let state,reason;
 if(['retracted','expression-of-concern'].includes(n.integrity)){state='quarantined';reason='publication-integrity-alert'}
 else if(n.relevance==='not-relevant'||n.applicability==='not-applicable'){state='excluded';reason='scope-mismatch'}
 else if(n.access!=='full-text'){state='incomplete';reason='full-text-not-read'}
 else if(n.integrity!=='no-notice-found'){state='incomplete';reason='publication-status-needs-review'}
 else if(Object.keys(enums).some(k=>n[k]==='unknown')||n.outcome==='not-reported'){state='incomplete';reason='missing-assessment'}
 else if(n.methods==='serious-limitations'){state='limited';reason='serious-methodological-limitations'}
 else if(n.relevance==='indirect'||n.applicability==='limited'||!['adult-cyclists','masters-cyclists'].includes(n.population)){state='limited';reason='indirect-applicability'}
 else {state='ready-for-human-synthesis';reason='structured-note-complete'}
 return {schema:'R11E-screening-v1',pmid:n.pmid,topic:n.topic,referenceIdentity:n.identity,reviewedAt:n.reviewedAt,state,reason,declaredByHuman:true,independentlyVerified:false,scientificReviewCompleted:false,certaintyRated:false,causalEffectEstablished:false,activePrescription:false,changeGrid:false,persisted:false};
}
export function synthesisPreview(l,notes,topic,now){
 ck(Array.isArray(notes)&&notes.length<=100&&typeof topic==='string'&&own(TOPICS,topic),'Synthèse invalide');
 const ids=new Set(),results=[];
 for(const n of notes){ck(n?.topic===topic&&!ids.has(n.pmid),'Note dupliquée ou hors thème');ids.add(n.pmid);results.push(assess(l,n,now))}
 const eligible=results.filter(r=>r.state==='ready-for-human-synthesis'),eligibleIds=new Set(eligible.map(x=>x.pmid));
 const directions=[...new Set(notes.filter(n=>eligibleIds.has(n.pmid)).map(n=>n.outcome))].sort();
 return {schema:'R11E-synthesis-preview-v1',topic,counts:Object.fromEntries(['quarantined','excluded','incomplete','limited','ready-for-human-synthesis'].map(k=>[k,results.filter(x=>x.state===k).length])),declaredDirections:directions,divergenceToReview:directions.length>1||directions.includes('mixed'),reviewRequired:true,systematicReview:false,pooledEffect:null,certaintyRated:false,scientificReviewCompleted:false,activePrescription:false,persisted:false};
}
export function identityFor(l,pmid,now){const r=collectCandidates(l,now).candidates.find(x=>x.reference.pmid===pmid);ck(r,'Référence indisponible');return identity(r.reference)}
