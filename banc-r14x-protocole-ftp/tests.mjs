import {prepareAssessmentPlan,publicSummary} from './plan.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const date='2026-12-20',make=(power=true)=>({mode:'simulation',date,planId:'synthetic-plan',preview:{summary:{schema:'R14M-reservation-preview-v1',simulation:true,exerciseClearance:false,activePrescription:false,appointment:'ftp-review',caution:'no-reported-alert'},ledger:{schema:'R14A-appointments-v1',revision:1,months:[{month:'2026-12',date,kind:'ftp-review',state:'planned'}]},rows:[{date,appointment:{kind:'ftp-review',origin:'coach'}}]},profile:{source:'simulation-fixture',revision:'synthetic-profile',budgetS:5400,cooldownS:600,ftpWarmupProtocol:'ftp20-standardized-v1',ftpWarmupQualified:true,referenceWarmupS:900},equipment:{source:'simulation-fixture',heartMonitorQualified:true,cadenceMonitorQualified:true,powerStatus:power?'available-qualified':'unavailable',indoorTrainerQualified:true,calibrationVerified:true,powerDevice:'synthetic-meter'},route:{source:'simulation-fixture',revision:'synthetic-route',asphaltVerified:true,referenceWindowQualified:true,conditionsReviewRequired:true,referenceProtocol:'reference-A'}});
 const run=(edit=()=>{},power=true)=>{const a=make(power);edit(a);return prepareAssessmentPlan(a)};
 test('puissance qualifiée : fenêtre fixe avant départ',()=>{const r=run();return r.method==='power-20'&&r.startOffsetS===2700&&r.durationS===1200&&r.phases[1].startS===2700});
 test('sans puissance : référence route, pas de watts inventés',()=>{const r=run(()=>{},false);return r.method==='road-reference'&&r.startOffsetS===900&&r.noPowerEstimated&&r.powerDevice===null});
 test('pas de substitution silencieuse si capteur puissance non qualifié',()=>run(x=>x.equipment.powerStatus='unqualified').status==='deferred');
 test('équipement cardiaque et cadence obligatoires',()=>run(x=>x.equipment.heartMonitorQualified=false).status==='deferred'&&run(x=>x.equipment.cadenceMonitorQualified=false).status==='deferred');
 test('étalonnage manquant bloque branche puissance',()=>run(x=>x.equipment.calibrationVerified=false).reason==='power-protocol-unqualified');
 test('échauffement spécifique non qualifié bloque branche puissance',()=>run(x=>x.profile.ftpWarmupQualified=false).reason==='power-protocol-unqualified');
 test('parcours non qualifié bloque référence',()=>run(x=>x.route.referenceWindowQualified=false,false).reason==='road-reference-unqualified');
 test('budget de durée insuffisant : aucun protocole',()=>run(x=>x.profile.budgetS=3000).reason==='over-budget');
 test('rendez-vous guidé ordinaire non transformé en test',()=>run(x=>x.preview.summary.appointment='guided').status==='deferred');
 test('signal défavorable reporte test',()=>run(x=>x.preview.summary.caution='review-before-intensity').status==='deferred');
 test('réservation provisoire ne donne pas protocole',()=>run(x=>x.preview.ledger.months[0].state='deferred').status==='deferred');
 test('structure visuelle vocale requise, aucune intensité générée',()=>{const r=run();return r.phases.map(x=>x.role).join(',')==='warmup,assessment,cooldown'&&r.visualGuidanceRequired&&r.voiceGuidanceRequired&&r.intensityTargets===null&&!r.activePrescription&&!r.actualAudioEnabled});
 test('source intacte et aucun identifiant dans résumé',()=>{const a=make(),s=JSON.stringify(a),r=prepareAssessmentPlan(a);return s===JSON.stringify(a)&&!JSON.stringify(publicSummary(r)).includes(a.planId)});
 test('mode réel refusé',()=>{try{run(x=>x.mode='live');return false}catch{return true}});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
