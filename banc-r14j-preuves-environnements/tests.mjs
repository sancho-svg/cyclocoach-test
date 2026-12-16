import {combineReferenceEvidence} from './combine.mjs';
import {now,feel,fixture} from '../banc-r14e-synthese-forme/load-fixture.mjs';
import {series,indoor,road} from '../banc-r14e-synthese-forme/performance-fixture.mjs';
export function runTests(){
 const checks=[],test=(name,fn)=>{try{checks.push({name,ok:fn()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const indoorRows=()=>series(indoor).map(x=>({...x,activityId:'i-'+x.activityId})),roadRows=(a=130,b=138)=>series(road,a,b).map(x=>({...x,activityId:'r-'+x.activityId}));
 const envelope=(records,excluded=0)=>({records,summary:{schema:'R14I-reference-archive-v1',simulation:true,archivesVerified:2,indexVerified:true,allFitIntegrityVerified:true,primaryCountedOnce:true,readOnly:true,activeApplicationModified:false,provenanceQualifiedBeyondIntegrity:false,accepted:records.length,requested:records.length+excluded,inspected:records.length+excluded,rejected:excluded?{'provenance-unconfirmed':excluded}:{}}});
 const run=(o={})=>combineReferenceEvidence({mode:'simulation',archive:envelope([...indoorRows(),...roadRows()]),referenceByKind:{'indoor-power':indoor,'road-speed':road},trend:fixture(),feel,now,...o}),reject=f=>{try{f();return false}catch{return true}};
 test('deux environnements séparés, sans cumul de journées',()=>{const r=run();return r.cohorts['indoor-power'].comparison.coverage.recentDays===4&&r.cohorts['road-speed'].comparison.coverage.recentDays===4&&r.coverage.accepted===16});
 test('progrès intérieur et dégradation route restent visibles',()=>{const r=run({archive:envelope([...indoorRows(),...roadRows(145,135)])});return r.interpretation==='discordant-environments'&&r.caution==='review-before-intensity'});
 test('données favorables ne donnent pas autorisation',()=>{const r=run();return !r.guidedSessionAuthorized&&!r.ftpAuthorized&&!r.thresholdChangeAuthorized&&r.assessment.fitness==='not-estimated'});
 test('symptômes prioritaires sur deux observations favorables',()=>run({feel:{...feel,health:'warning'}}).caution==='stop-and-seek-medical-help');
 test('fatigue déclarée prioritaire',()=>run({feel:{...feel,fatigue:'high'}}).caution==='defer-intensity-review');
 test('hausse de charge et observations favorables',()=>run({trend:fixture(i=>i>=35?60:20)}).interpretation==='mixed-load-and-performance');
 test('absence de référence routière explicitée',()=>{const r=run({referenceByKind:{'indoor-power':indoor}});return r.cohorts['road-speed'].state==='reference-not-defined'&&r.coverage.unassigned===8&&r.caution==='insufficient-context'});
 test('preuves trop rares non compensées par autre environnement',()=>{const r=run({archive:envelope([...indoorRows(),...roadRows().slice(0,2)])});return r.cohorts['road-speed'].comparison.comparison.direction==='insufficient'&&r.caution==='insufficient-context'});
 test('exclusions de provenance visibles',()=>{const r=run({archive:envelope([...indoorRows(),...roadRows()],3)});return r.coverage.excluded===3&&r.caution==='insufficient-context'});
 test('inventaire incohérent refusé',()=>{const a=envelope(indoorRows());a.summary.inspected++;return reject(()=>run({archive:a}))});
 test('même activité dans deux cohortes refusée',()=>{const a=indoorRows(),b=roadRows();b[0].activityId=a[0].activityId;return reject(()=>run({archive:envelope([...a,...b])}))});
 test('référence étrangère au type refusée',()=>reject(()=>run({referenceByKind:{'road-speed':indoor}})));
 test('résultat ne contient ni identifiant ni trace',()=>{const a=envelope([...indoorRows(),...roadRows()]),before=JSON.stringify(a),r=run({archive:a}),j=JSON.stringify(r);return before===JSON.stringify(a)&&!j.includes('"activityId"')&&!j.includes('"trace"')&&!r.coordinatesExported&&!r.activePrescription});
 test('aucun usage réel autorisé',()=>reject(()=>run({mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
