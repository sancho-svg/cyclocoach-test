import {reviewCardiacReferences,publicSummary} from './review.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const now=Date.parse('2026-12-16T12:00:00Z'),DAY=86400000,current={revision:'profile-A',rest:55,threshold:158,max:172};
 const method={rest:'standardized-waking-rest',threshold:'qualified-cycling-threshold-assessment',max:'verified-cycling-peak'};
 const obs=(kind,values)=>values.map((value,i)=>({id:kind+'-'+i,kind,at:now-(i+1)*DAY,value,method:method[kind],source:'simulation-fixture',provenanceVerified:true,artifactReviewPassed:true,protocolVerified:true,healthConcern:false,sport:'cycling',independentAssessmentVerified:true,peakSustainedVerified:true}));
 const run=(observations=[],extra={})=>reviewCardiacReferences({mode:'simulation',current,observations,now,...extra}),reject=f=>{try{f();return false}catch{return true}};
 test('repos répété : candidat sans modification',()=>{const r=run(obs('rest',[50,51,50,51,50]));return r.rows.rest.candidate===50&&!r.automaticUpdate});
 test('seuil cycliste indépendant et répété',()=>run(obs('threshold',[163,164,163])).rows.threshold.candidate===163);
 test('FC moyenne plus basse sur parcours ne modifie pas seuil',()=>{const a=obs('threshold',[150,151,150]);a.forEach(x=>x.method='road-efficiency');return run(a).rows.threshold.candidate===null});
 test('pic FTP moyen non assimilé à seuil',()=>{const a=obs('threshold',[164,164,164]);a.forEach(x=>x.independentAssessmentVerified=false);return run(a).rows.threshold.candidate===null});
 test('maximum observé répété constitue plancher, pas maximum prouvé',()=>{const r=run(obs('max',[177,178]));return r.rows.max.candidate===177&&r.rows.max.status==='higher-observed-floor-review'&&!r.clinicalThresholdProven});
 test('pics inférieurs ne diminuent jamais FC max',()=>run(obs('max',[160,161,162])).rows.max.candidate===null);
 test('pic isolé ne suffit pas',()=>run(obs('max',[180])).rows.max.status==='insufficient');
 test('plusieurs observations même jour ne gonflent pas preuves',()=>{const a=obs('rest',[50,50,50,50,50]);a.forEach(x=>x.at=now-DAY);return run(a).rows.rest.observedDays===1&&run(a).rows.rest.candidate===null});
 test('résultats discordants refusés',()=>run(obs('threshold',[150,163,164])).rows.threshold.status==='discordant');
 test('écart minime non retenu',()=>run(obs('threshold',[159,160,159])).rows.threshold.status==='no-confirmed-shift');
 test('capteur non qualifié, santé préoccupante exclus',()=>{const a=obs('rest',[50,50,50,50,50]);a[0].artifactReviewPassed=false;a[1].healthConcern=true;return run(a).rows.rest.candidate===null});
 test('données course à pied non transférées au cyclisme',()=>{const a=obs('threshold',[164,164,164]);a[0].sport='running';return run(a).rows.threshold.candidate===null});
 test('observation ancienne ou du jour écartée',()=>{const a=obs('threshold',[164,164,164]);a[0].at=now;a[1].at=now-91*DAY;return run(a).rows.threshold.observedDays===1});
 test('valeurs incompatibles signalées, pas de correction forcée',()=>{const r=run(obs('threshold',[175,175,175]));return !r.consistent&&!r.automaticUpdate});
 test('identifiant dupliqué refusé',()=>{const a=obs('threshold',[164,164,164]);return reject(()=>run([...a,a[0]]))});
 test('original intact, résumé sans valeurs cardiaques',()=>{const a=obs('rest',[50,50,50,50,50]),s=JSON.stringify(a),r=run(a);return s===JSON.stringify(a)&&!JSON.stringify(publicSummary(r)).includes('"candidate"')&&!r.exerciseClearance});
 test('mode réel refusé',()=>reject(()=>run([],{mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
