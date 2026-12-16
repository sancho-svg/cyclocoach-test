import {emptyRegister,declareHistory,reviewRegister,validateRegister,publicSummary} from './register.mjs';
const now=Date.parse('2026-12-16T12:00:00Z'),cmd={explicit:true,expectedRevision:0,status:'declared-assessment',date:'2026-06-16',method:'reference-no-power'};
const add=(r=emptyRegister(),c=cmd,t=now)=>declareHistory(r,c,t),review=r=>reviewRegister(r,now);
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 test('registre vide : historique inconnu, aucune échéance inventée',()=>{const r=review(emptyRegister());return r.historyStatus==='unknown'&&r.declaredReviewDue===null&&!r.ledger.historyVerified});
 test('déclaration sans puissance ne devient pas FTP',()=>{const r=review(add());return r.declared.kind==='reference-no-power'&&r.verifiedFTP===null&&r.ledger.lastAssessment===null});
 test('échéance indicative à six mois',()=>{const r=review(add());return r.declaredReviewDate==='2026-12-16'&&r.declaredReviewDue===true&&!r.assessmentDueVerified});
 test('déclaration de test avec puissance ne devient pas mesure vérifiée',()=>{const r=review(add(emptyRegister(),{...cmd,method:'power-derived'}));return r.verifiedFTP===null&&!r.declared.verified});
 test('aucune évaluation connue ne prouve pas absence historique',()=>{const r=review(add(emptyRegister(),{...cmd,status:'no-known-assessment',date:null,method:null}));return !r.ledger.historyVerified&&r.declaredReviewDate===null});
 test('consentement explicite nécessaire',()=>reject(()=>add(emptyRegister(),{...cmd,explicit:false})));
 test('révision périmée refusée',()=>reject(()=>add(add(),cmd)));
 test('date future refusée',()=>reject(()=>add(emptyRegister(),{...cmd,date:'2027-01-01'})));
 test('date invalide refusée',()=>reject(()=>add(emptyRegister(),{...cmd,date:'2026-02-30'})));
 test('aucun effacement de déclaration antérieure',()=>reject(()=>add(add(),{...cmd,expectedRevision:1,status:'unknown',date:null,method:null})));
 test('aucun recul de date de référence',()=>reject(()=>add(add(),{...cmd,expectedRevision:1,date:'2026-06-15'})));
 test('répétition identique sans duplication',()=>{const r=add();return add(r,{...cmd,expectedRevision:1})===r});
 test('nouvelle déclaration conserve ancienne',()=>{const r=add(),n=add(r,{...cmd,expectedRevision:1,date:'2026-12-15'});return n.events.length===2&&r.events.length===1&&n.events[0].date===r.events[0].date});
 test('horloge incohérente refusée',()=>reject(()=>reviewRegister(add(),now-1)));
 test('diagnostic sans date ni valeurs sportives',()=>{const r=review(add()),s=JSON.stringify(publicSummary(r));return !s.includes('2026')&&!r.activePrescription&&!r.externalSettingsChanged});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
