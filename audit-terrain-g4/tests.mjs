import {inspectShadow,reviewG4} from './review.mjs';
import {Shadow,allShadowTests} from '../terrain-guide-g4/shadow.mjs';
import {runStatusTests,cadenceReport} from '../terrain-guide-g4/status.mjs';
import {UnifiedRows} from '../terrain-guide-g4/unified.mjs';
import {makeG2,makeFit,UTC} from '../audit-terrain-g2/binary-fixture.mjs';
function fixture({grade=5,n=200,altitudeAccuracy=.2}={}){
 const d=makeG2(),u=new UnifiedRows(),s=new Shadow();
 for(let i=0;i<n;i++){const t=i*1000,p={timestamp:UTC+t,coords:{latitude:i*5/111194.9266,longitude:0,accuracy:1,speed:5,altitude:100+i*5*grade/100,altitudeAccuracy,heading:0}};
 s.ingest(p,p.timestamp,t,'moving',true);
 const row=u.sample({elapsedMs:t,utcMs:UTC+t,mono:t,latest:{sample:{classification:'moving',nativeKmh:18,estimatedKmh:null,accuracy:1,altitude:p.coords.altitude,altitudeAccuracy,ageMs:0}},lastGps:t,heart:{linked:true,valid:true,value:130},cadence:{linked:true,valid:true,value:80},screenHeld:true});
 row.shadow=s.sample(row);}
 const elapsed=(n-1)*1000+500;
 return {...d,version:'Terrain-guide-G4',cache:{ok:true,passed:11,total:11},statusTests:runStatusTests(),shadowTests:allShadowTests(),shadowFault:null,shadow:s.report(),elapsedMs:elapsed,endedAt:new Date(UTC+elapsed).toISOString(),rows:u.rows,gps:{accepted:n,rejected:0,errors:0},ble:{bothObservedAt:u.bothObservedAt,counts:{heart:{connections:1,notifications:n},cadence:{connections:1,notifications:n}},rowsTruncated:false,cadenceStatus:cadenceReport(u.rows)},events:[{type:'depart',elapsedMs:0,detail:'hors connexion'},{type:'fin',elapsedMs:elapsed,detail:'Arrêt volontaire'}]};
}
export async function runG4ReviewTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 await check('Rejeu pente 5 % et cible expérimentale',()=>{const r=inspectShadow(fixture());return r.status==='coherent'&&r.targetRows>0&&r.classConsistentRows>0&&r.observedEvents.some(e=>e.type==='cadence')});
 await check('Descente sans correction',()=>{const r=inspectShadow(fixture({grade:-5}));return r.targetRows===0&&!r.observedEvents.some(e=>e.type==='cadence')});
 await check('Pente indisponible : aucune cible',()=>{const r=inspectShadow(fixture({altitudeAccuracy:30}));return r.longGradeRows===0&&r.targetRows===0&&r.gradeCoveragePct===0});
 await check('Hydratation enregistrée une seule fois après 600 s qualifiées',()=>{const r=inspectShadow(fixture({n:610}));return r.observedEvents.filter(e=>e.type==='hydratation').length===1});
 await check('Cap natif distingué du cap géométrique',()=>{const r=inspectShadow(fixture());return r.nativeHeadingRows===200&&r.courseRows===0});
 await check('Écart entre fenêtres descriptif, non exactitude',()=>{const r=inspectShadow(fixture());return r.shortLongMeanAbsoluteDifference<.01&&!r.gradeAccuracyProven&&!r.rawGPSRecomputed});
 await check('Cible altérée refusée',()=>reject(()=>{let d=fixture();d.rows.at(-1).shadow.target=[60,61];return inspectShadow(d)}));
 await check('Pente sans fenêtre refusée',()=>reject(()=>{let d=fixture();d.rows[0].shadow.gradeLong=5;return inspectShadow(d)}));
 await check('Position périmée refusée',()=>reject(()=>{let d=fixture();d.rows.at(-1).shadow.fixAt=0;return inspectShadow(d)}));
 await check('Hydratation incohérente refusée',()=>reject(()=>{let d=fixture();d.rows.at(-1).shadow.hydrationSlot=2;return inspectShadow(d)}));
 await check('Activation audio déclarée refusée',()=>reject(()=>{let d=fixture();d.shadow.audioActive=true;return inspectShadow(d)}));
 await check('Résumé événements divergent refusé',()=>reject(()=>{let d=fixture();d.shadow.events=[];return inspectShadow(d)}));
 await check('Panne expérimentale : préfixe exploitable',()=>{let d=fixture();d.shadowFault='incident';d.shadow=null;for(let i=100;i<d.rows.length;i++)d.rows[i].shadow=null;let r=inspectShadow(d);return r.status==='partial'&&r.observedRows===100&&r.missingShadowRows===100});
 await check('Reprise non autorisée après panne refusée',()=>reject(()=>{let d=fixture();d.shadowFault='incident';d.shadow=null;d.rows[100].shadow=null;return inspectShadow(d)}));
 await check('FIT binaire et observations combinés sans appariement',async()=>{let r=await reviewG4(JSON.stringify(fixture()),makeFit());return r.sourceCache.passed===11&&r.shadow?.status==='coherent'&&r.fit.metadata.reportedOverlapMs===5000&&!r.gradeComparisonWithFitAuthorized&&!r.duraProtocolVerified});
 await check('FIT corrompu : observations conservées',async()=>{let r=await reviewG4(JSON.stringify(fixture()),makeFit({brokenCrc:true}));return r.fit===null&&r.fitError.includes('CRC')&&r.shadow?.status==='coherent'});
 await check('Observation altérée : bilan capteurs conservé',async()=>{let d=fixture();d.rows.at(-1).shadow.target=[60,61];let r=await reviewG4(JSON.stringify(d));return r.shadow===null&&!!r.shadowError&&r.common.coverage.observedBuckets===200});
 await check('Diagnostic original préservé',()=>{let d=fixture(),before=JSON.stringify(d);inspectShadow(d);return before===JSON.stringify(d)});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
