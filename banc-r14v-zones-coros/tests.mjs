import {prepareCorosWorksheet,publicSummary} from './worksheet.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const now=Date.parse('2026-12-16T12:00:00Z'),DAY=86400000;
 const current={revision:'synthetic-profile',rest:60,threshold:150,max:180};
 const method={rest:'standardized-waking-rest',threshold:'qualified-cycling-threshold-assessment',max:'verified-cycling-peak'};
 const obs=(kind,values)=>values.map((value,i)=>({id:kind+'-'+i,kind,at:now-(i+1)*DAY,value,method:method[kind],source:'simulation-fixture',provenanceVerified:true,artifactReviewPassed:true,protocolVerified:true,healthConcern:false,sport:'cycling',independentAssessmentVerified:true,peakSustainedVerified:true}));
 const make=(model='threshold')=>{
  const p=[6000,7000,8000,9000,10000],old=p.map(x=>Math.round(model==='threshold'?150*x/10000:model==='max'?180*x/10000:60+120*x/10000));
  return {mode:'simulation',current:{...current},observations:[...obs('rest',[55,55,55,55,55]),...obs('threshold',[155,155,155]),...obs('max',[184,185])],now,settings:{source:'simulation-fixture',profileRevision:current.revision,device:'DURA',modelVerified:true,roundingVerified:true,boundaryConvention:'inclusive-lower-open-extremes',model,rounding:'nearest',percentBasisPoints:p,currentLowerCutpoints:old,labels:['Zone 1','Zone 2','Zone 3','Zone 4','Zone 5','Zone 6']},confirmation:{source:'simulation-fixture',profileRevision:current.revision,independentReviewVerified:true,id:'review-A',accepted:[{kind:'threshold',value:155,independentValueVerified:true}]}};
 };
 const run=(edit=()=>{},model='threshold')=>{const x=make(model);edit(x);return prepareCorosWorksheet(x)};
 test('six zones seuil, anciennes et nouvelles limites exactes',()=>{const r=run();return r.status==='worksheet-preview'&&r.rows.length===6&&r.rows[0].previous.upper===89&&r.rows[0].proposed.upper===92&&r.rows[5].proposed.lower===155&&r.rows[5].proposed.upper===null});
 test('seuil modifié ne change pas zones FC maximale',()=>run(()=>{},'max').rows.every(x=>!x.changed));
 test('réserve FC : nouvelles limites après changement repos',()=>{const r=run(x=>x.confirmation.accepted=[{kind:'rest',value:55,independentValueVerified:true}],'reserve');return r.rows[0].previous.upper===131&&r.rows[0].proposed.upper===129});
 test('max confirmé indépendamment, pas simple pic',()=>{const r=run(x=>x.confirmation.accepted=[{kind:'max',value:185,independentValueVerified:true}],'max');return r.rows[0].proposed.upper===110&&!r.automaticUpdate});
 test('plancher observé ne suffit pas sans confirmation',()=>run(x=>x.confirmation.accepted=[{kind:'max',value:184,independentValueVerified:false}],'max').status==='review-required');
 test('valeur inférieure au plancher refusée',()=>run(x=>x.confirmation.accepted=[{kind:'max',value:183,independentValueVerified:true}],'max').reason==='confirmation-not-supported');
 test('modèle inconnu ou arrondi inconnu refusés',()=>run(x=>x.settings.modelVerified=false).rows.length===0&&run(x=>x.settings.roundingVerified=false).rows.length===0);
 test('divergence avec zones affichées interdit fiche',()=>run(x=>x.settings.currentLowerCutpoints[0]++).reason==='current-displayed-zones-do-not-match');
 test('pourcentages personnalisés conservés',()=>{const r=run(x=>{x.settings.percentBasisPoints[0]=6500;x.settings.currentLowerCutpoints[0]=98});return r.rows[0].proposed.upper===100});
 test('aucun changement de référence non retenue',()=>{const r=run();return r.references.find(x=>x.kind==='rest').proposed===60&&r.references.find(x=>x.kind==='max').proposed===180});
 test('absence de confirmation ne calcule pas nouvelle zone',()=>run(x=>x.confirmation=null).rows.length===0);
 test('aucune référence confirmée ne génère pas fiche trompeuse',()=>run(x=>x.confirmation.accepted=[]).status==='no-change');
 test('pas de fusion de profils de versions différentes',()=>run(x=>x.settings.profileRevision='obsolete').status==='review-required');
 test('aucune zone chevauchée ou trouée',()=>{const r=run();return r.rows.slice(1).every((x,i)=>x.proposed.lower===r.rows[i].proposed.upper+1)});
 test('aucun accès COROS ni synchronisation prétendue',()=>{const r=run();return !r.corosAccountAccessed&&!r.duraSyncVerified&&!r.automaticUpdate&&r.manualVerificationRequired});
 test('source intacte, diagnostic sans valeurs',()=>{const x=make(),s=JSON.stringify(x),r=prepareCorosWorksheet(x);return s===JSON.stringify(x)&&!JSON.stringify(publicSummary(r)).includes('"references"')});
 test('mode réel refusé',()=>{try{run(x=>x.mode='live');return false}catch{return true}});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
