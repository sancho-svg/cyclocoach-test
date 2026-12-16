// R14X — prepare the semiannual assessment format before departure.
// A preview is not a physiological prescription, safety certification, or start command.
const ck=(x,m)=>{if(!x)throw Error(m)},token=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x),int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
export function prepareAssessmentPlan({mode,preview,date,planId,profile,equipment,route}={}){
 ck(mode==='simulation'&&token(planId)&&typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date+'T00:00:00Z'))&&new Date(Date.parse(date+'T00:00:00Z')).toISOString().slice(0,10)===date,'invalid-context');
 const s=preview?.summary,l=preview?.ledger;
 ck(s?.schema==='R14M-reservation-preview-v1'&&s.simulation===true&&s.exerciseClearance===false&&s.activePrescription===false&&l?.schema==='R14A-appointments-v1'&&Array.isArray(l.months)&&Array.isArray(preview.rows),'invalid-preview');
 const base={schema:'R14X-assessment-plan-v1',planId,simulation:true,activePrescription:false,exerciseClearance:false,actualAudioEnabled:false,requiresDayReview:true,persisted:false,method:null,phases:[]};
 const refuse=reason=>({...base,status:'deferred',reason});
 const row=l.months.find(x=>x.month===date.slice(0,7));
 if(s.appointment!=='ftp-review'||s.caution!=='no-reported-alert'||row?.date!==date||row.kind!=='ftp-review'||row.state!=='planned'||!preview.rows.some(x=>x.date===date&&x.appointment?.kind==='ftp-review'&&x.appointment.origin==='coach'))return refuse('appointment-not-qualified');
 if(profile?.source!=='simulation-fixture'||!token(profile.revision)||!int(profile.budgetS,1200,21600)||!int(profile.cooldownS,60,3600)||equipment?.source!=='simulation-fixture'||equipment.heartMonitorQualified!==true||equipment.cadenceMonitorQualified!==true||!['available-qualified','unavailable','unqualified'].includes(equipment.powerStatus))return refuse('profile-or-equipment-unqualified');
 let method,protocol,environment,warmupS,routeRevision=null,powerDevice=null;
 if(equipment.powerStatus==='available-qualified'){
  if(equipment.indoorTrainerQualified!==true||equipment.calibrationVerified!==true||!token(equipment.powerDevice)||profile.ftpWarmupProtocol!=='ftp20-standardized-v1'||profile.ftpWarmupQualified!==true)return refuse('power-protocol-unqualified');
  method='power-20';protocol='ftp20-standardized-v1';environment='indoor';warmupS=2700;powerDevice=equipment.powerDevice;
 }else if(equipment.powerStatus==='unavailable'){
  if(route?.source!=='simulation-fixture'||!token(route.revision)||route.asphaltVerified!==true||route.referenceWindowQualified!==true||route.conditionsReviewRequired!==true||!token(route.referenceProtocol)||!int(profile.referenceWarmupS,600,3600))return refuse('road-reference-unqualified');
  method='road-reference';protocol=route.referenceProtocol;environment='road';warmupS=profile.referenceWarmupS;routeRevision=route.revision;
 }else return refuse('power-status-unqualified');
 const totalS=warmupS+1200+profile.cooldownS;if(totalS>profile.budgetS)return refuse('over-budget');
 const phases=[{role:'warmup',seconds:warmupS,guideLabel:'Échauffement spécifique',requiresQualifiedPrescription:true},{role:'assessment',seconds:1200,guideLabel:method==='power-20'?'Évaluation de puissance':'Séquence de référence',requiresQualifiedPrescription:true},{role:'cooldown',seconds:profile.cooldownS,guideLabel:'Retour au calme',requiresQualifiedPrescription:true}];
 let t=0;for(const p of phases){p.startS=t;t+=p.seconds;p.endS=t;}
 return {...base,status:'format-prepared',reason:'requires-personalized-prescription',date,ledgerRevision:l.revision,profileRevision:profile.revision,method,protocol,environment,routeRevision,powerDevice,startOffsetS:warmupS,durationS:1200,totalS,phases,visualGuidanceRequired:true,voiceGuidanceRequired:true,noPowerEstimated:method==='road-reference',intensityTargets:null,routeConditionsCertified:false};
}
export function publicSummary(x){return {schema:x.schema,status:x.status,reason:x.reason,method:x.method,phaseCount:x.phases.length,simulation:true,activePrescription:false,personalValuesExported:false}}
