import {evaluateAssessment,publicSummary} from './assessment.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const t=1160000000,raw=(road=false)=>{const end=road?1800:3900;return [{global:18,fields:{2:t,5:2,6:road?7:6,7:end*1000,8:end*1000}},{global:21,fields:{0:0,1:0,253:t}},{global:21,fields:{0:0,1:4,253:t+end}},...Array.from({length:end+1},(_,i)=>({global:20,fields:{253:t+i,0:Math.round((49+i*6/111194.9266)*2147483648/180),1:Math.round(.2*2147483648/180),2:2750,3:130,4:90,5:i*600,6:6000,...(road?{}:{7:200})}}))]};
 const input=(road=false)=>({mode:'simulation',messages:raw(road),plan:{id:'test-A',activityId:'ride-A',method:road?'road-reference':'power-20',protocol:'ftp20-standardized-v1',startOffsetS:road?600:2700,durationS:1200},meta:{source:'simulation-fixture',activityId:'ride-A',primary:true,archiveIntegrityVerified:true,protocolAssociationVerified:true,heartSensorVerified:true,powerMeasured:!road,calibrationVerified:true,powerDevice:'meter-A',warmupProtocolVerified:true,conditionsVerified:true,protocol:'reference-A',setup:'bike-A',surface:'dry',noDraftingConfirmed:true,weather:{sourceQualified:true,activityId:'ride-A',fromMs:631065600000+(t+600)*1000,toMs:631065600000+(t+1800)*1000,complete:true,temperature:19,headwind:0,crosswind:1}},outcome:{planId:'test-A',activityId:'ride-A',completed:true,interrupted:false,safetyEvent:false,phaseHistoryVerified:true}});
 const run=(edit=()=>{},road=false)=>{const x=input(road);edit(x);return evaluateAssessment(x)},reject=f=>{try{f();return false}catch{return true}};
 test('200 W mesurés donnent FTP20 estimée 190 W',()=>{const r=run();return r.ftpWatts===190&&r.meanPowerWatts===200&&r.ftpEstimated&&!r.physiologicalThresholdProven});
 test('sans puissance référence route sans watts',()=>{const r=run(()=>{},true);return r.status==='evaluated'&&r.ledgerResult==='reference-no-power'&&r.ftpWatts===null&&r.reference.distanceM===7200});
 test('pas de conversion cardiaque en watts',()=>run(x=>x.meta.powerMeasured=false).ftpWatts===null);
 test('échec de puissance ne bascule pas silencieusement vers référence',()=>{const r=run(x=>delete x.messages[3000].fields[7]);return r.status==='non-evaluable'&&r.ledgerResult===null&&r.method==='power-20'});
 test('interruption ou alerte invalide le résultat',()=>run(x=>x.outcome.interrupted=true).ledgerResult===null&&run(x=>x.outcome.safetyEvent=true).ledgerResult===null);
 test('association exacte obligatoire',()=>run(x=>x.outcome.activityId='other').ledgerResult===null);
 test('échauffement spécifique non confirmé refusé',()=>run(x=>x.meta.warmupProtocolVerified=false).reason==='power-protocol-unqualified');
 test('étalonnage non confirmé refusé',()=>run(x=>x.meta.calibrationVerified=false).ftpWatts===null);
 test('lacune de mesure refusée',()=>run(x=>x.messages.splice(3000,1)).reason==='samples-incomplete');
 test('doublon temporel refusé',()=>run(x=>x.messages.splice(3000,0,x.messages[3000])).reason==='time-ambiguous');
 test('zéro réellement mesuré inclus dans moyenne',()=>{const r=run(x=>x.messages[3000].fields[7]=0);return r.meanPowerWatts<200&&r.meanPowerWatts>199&&r.status==='evaluated'});
 test('météo absente : référence non évaluée',()=>run(x=>x.meta.weather=null,true).ledgerResult===null);
 test('aucune modification automatique des seuils',()=>!run().thresholdChangeAuthorized&&!run().activePrescription&&!run().learningEligible);
 test('données sources intactes et rapport public sans watts',()=>{const x=input(),s=JSON.stringify(x),r=evaluateAssessment(x);return s===JSON.stringify(x)&&!JSON.stringify(publicSummary(r)).includes('190')});
 test('mode réel refusé',()=>reject(()=>run(x=>x.mode='live')));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
