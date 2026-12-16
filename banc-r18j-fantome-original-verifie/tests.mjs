import {resolveCandidate,publicSummary as originalSummary} from './resolve.mjs';
import {screenPairs} from '../banc-r18i-fantome-references-privees/geometry.mjs';
import {distance} from '../banc-r17a-fantome-chronologie/timeline.mjs';
import {inspectTechnicalInventory,inspectLocalInventory,publicSummary} from '../banc-r18i-fantome-references-privees/inventory.mjs';
import {roadFixture} from '../banc-r14j-preuves-environnements/road-fixture.mjs';
import {prepareBundle} from '../banc-r8f2-stockage/sources.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';
function storedZip(files){
 const rows=files.map((f,i)=>({name:new TextEncoder().encode('ride-'+i+'.fit'),b:new Uint8Array(f)}));
 const local=rows.reduce((s,x)=>s+30+x.name.length+x.b.length,0),central=rows.reduce((s,x)=>s+46+x.name.length,0);
 const out=new Uint8Array(local+central+22),v=new DataView(out.buffer),u16=(p,x)=>v.setUint16(p,x,true),u32=(p,x)=>v.setUint32(p,x,true);
 let p=0,q=local;
 for(const {name:n,b} of rows){
  const c=crc32(b);u32(p,0x04034b50);u16(p+4,20);u32(p+14,c);u32(p+18,b.length);u32(p+22,b.length);u16(p+26,n.length);out.set(n,p+30);out.set(b,p+30+n.length);
  u32(q,0x02014b50);u16(q+4,20);u16(q+6,20);u32(q+16,c);u32(q+20,b.length);u32(q+24,b.length);u16(q+28,n.length);u32(q+42,p);out.set(n,q+46);
  p+=30+n.length+b.length;q+=46+n.length;
 }
 u32(q,0x06054b50);u16(q+8,rows.length);u16(q+10,rows.length);u32(q+12,central);u32(q+16,local);return out.buffer;
}
const hex=x=>Array.from(new Uint8Array(x),n=>n.toString(16).padStart(2,'0')).join('');


export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const start=1165399200,a=roadFixture({start,elapsed:300,grade:0}),b=roadFixture({start:start+86400,elapsed:360,grade:0,events:false}),c=roadFixture({start:start+172800,elapsed:360,grade:0,edit:p=>p.i>=30&&p.i<=40?null:p}),d=roadFixture({start:start+259200,elapsed:360,grade:0,sub:6});
 const e=roadFixture({start:start+345600,elapsed:360,grade:0,timer:355,windows:[[0,100],[105,360]]}),idA=await hash(a),seed=await prepareBundle(new Blob([JSON.stringify({format:'CycloCoach',version:1,settings:[],rides:[{id:idA,fit:hex(a)}]})]),new Blob([storedZip([a])]));
 const files=[b,c,d,e].map(x=>new Blob([x]));
 const run=(o={},f=files)=>inspectTechnicalInventory(seed,f,o);
 await test('inventaire primaire complet sans double comptage',async()=>{const r=await run();return r.read.primary===5&&r.read.alternate===1&&r.road===4});
 await test('deux chronologies écoulées qualifiées, une stricte',async()=>{const r=await run();return r.eligible===3&&r.strict===2&&r.reasons['long-gps-gap']===1});
 await test('aucune preuve de faisabilité ou prescription',async()=>{const r=await run();return !r.routeFeasibilityVerified&&!r.realExecutionAuthorized&&!r.activePrescription});
 await test('pas de FIT ou trace dans résultat',async()=>{const r=await run();return !Object.hasOwn(r,'trace')&&!Object.hasOwn(r,'files')&&r.originalsPreserved});
 await test('progression de lecture sans répétition',async()=>{const ns=[];await run({progress:n=>ns.push(n)});return JSON.stringify(ns)==='[1,2,3,4,5,6]'});
 await test('doublon refusé',()=>reject(()=>run({},[...files,files[0]])));
 await test('annulation refuse un résultat partiel',async()=>{let active=true;return reject(()=>run({active:()=>active,progress:n=>{if(n===2)active=false}}))});
 await test('diagnostic agrégé sans identité ou coordonnées',async()=>{const p=publicSummary(await run()),s=JSON.stringify(p);return !s.includes(idA)&&!['lat','lon','points','trace','catalogSource','activityId'].some(k=>Object.hasOwn(p,k))&&!p.privateValuesExported});
 await test('pas de lecture réelle implicite',()=>reject(()=>inspectLocalInventory({explicit:false})));
 await test('priorités pause distinctes et exhaustives',async()=>{const r=await run();return r.pauseTiers[1]===1&&r.pauseTiers[2]===1&&r.pauseTiers[3]===1&&r.pauseTiers.excluded===0});
 await test('lacunes longues distinctes des données absentes',async()=>{const r=await run();return r.gpsFindings.longGpsGap===1&&r.gpsFindings.missingCoordinate===0});
 await test('pauses inventoriées même sur GPS refusé',async()=>{const r=await run();return r.pauseEvidenceCounts['no-pause-observed']===1&&r.pauseEvidenceCounts['no-pause-provisional']===1&&r.pauseEvidenceCounts['pause-evidence']===1&&r.pauseEvidenceCounts.unknown===1});
 await test('croisement des preuves exhaustif',async()=>{const r=await run();return Object.values(r.joint).reduce((a,b)=>a+b.total,0)===r.road&&r.joint.unknown.gpsCandidate===0&&r.joint.unknown.noLongGpsGap===0});
 await test('les bandes de départ restent descriptives',async()=>{const r=await run();return Object.values(r.joint).every(j=>Object.values(j.endpointBand).reduce((a,b)=>a+b,0)===j.total)&&!r.realExecutionAuthorized});
 await test('lacune inexpliquée distincte de pause déclarée',async()=>{const r=await run();return r.gapEvidence.activitiesWithLongGaps===1&&r.gapEvidence.activitiesWithUnexplainedGaps===1&&r.gapEvidence.activitiesWithCompatibleTimerStops===0});
 await test('inventaire minute exhaustif par sortie',async()=>{const r=await run();return r.minuteInventory['no-long-timer-stop-observed'].activities===3&&r.minuteInventory.unknown.activities===1});
 await test('arrêts individuels sans cumul artificiel',async()=>{const r=await run();return r.stopCounts['ordinary-stop']===1&&r.stopCounts['presumed-pause']===0});
 await test('absence de longs arrêts du chronomètre ne prouve pas absence physique',async()=>{const r=publicSummary(await run());return r.thresholdSeconds===60&&r.timerIntervalsOnly&&!r.physicalAbsenceOfLongStopsProven&&!r.realExecutionAuthorized});
 await test('absence événements demeure inconnue',async()=>{const r=await run();return r.stopReasons['events-unavailable']===1&&r.minuteInventory.unknown.activities===1});
 await test('seules les portions prioritaires sont examinées',async()=>{const r=await run();return r.observedSections.examined===2&&r.observedSections.candidates===2});
 await test('aucun parcours entier approuvé par le diagnostic',async()=>{const r=publicSummary(await run());return r.observedSectionOnly&&!r.referenceApproved&&!r.fullSessionReplayProven&&!r.realExecutionAuthorized});
 const trace=(n=300,shift=0,reverse=false)=>{const points=[];let along=0;for(let i=0;i<=n;i++){const p={lat:49+(reverse?n-i:i)*1800/n/111194.9266,lon:.2+shift,elapsedS:i};if(i)along+=distance(points.at(-1),p);points.push({...p,alongM:along})}return {schema:'R17V-observed-section-v1',points,gaps:[],lengthM:along}};
 await test('même géométrie à fréquences différentes',()=>{const r=screenPairs([trace(),trace(600)]);return r.complete&&r.potentialSameDirection===1&&!r.routeIdentityProven});
 await test('sens opposé exclu',()=>screenPairs([trace(),trace(300,0,true)]).endpointRejected===1);
 await test('routes éloignées exclues',()=>screenPairs([trace(),trace(300,.01)]).endpointRejected===1);
 await test('limite de capacité explicite',()=>!screenPairs(Array.from({length:33},()=>trace())).complete);
 await test('inventaire réel ne conserve que des agrégats',async()=>{const r=publicSummary(await run());return r.pairScreen.candidates===2&&r.pairScreen.complete&&!r.pairScreen.referenceApproved&&!JSON.stringify(r).includes('"points"')});
 await test('identifiants privés liés aux originaux qualifiés',async()=>{const r=await run();return r.privateReview.candidates.length===r.pairScreen.candidates&&r.privateReview.candidates.every(x=>/^[a-f0-9]{64}$/.test(x.id)&&x.observedLengthM>=1000)&&new Set(r.privateReview.candidates.map(x=>x.id)).size===r.privateReview.candidates.length});
 await test('couples privés reliés aux indices de la recherche',()=>{const r=screenPairs([trace(),trace(600)]);return JSON.stringify(r.privateMatches)==='[[0,1]]'});
 await test('aucun identifiant ni date dans le diagnostic public',async()=>{const r=await run(),p=publicSummary(r),s=JSON.stringify(p);return !Object.hasOwn(p,'privateReview')&&!Object.hasOwn(p.pairScreen,'privateMatches')&&r.privateReview.candidates.every(x=>!s.includes(x.id))&&!s.includes('startFitSeconds')});
 await test('aucune liste partielle exploitable en cas de dépassement',()=>{const r=screenPairs(Array.from({length:33},()=>trace()));return !r.complete&&!Object.hasOwn(r,'privateMatches')});
 const inventory=await run(),stamp={fingerprints:await Promise.all(files.map(async f=>hash(await f.arrayBuffer())))};
 const candidate=inventory.privateReview.candidates.find(x=>x.id===idA),independent=inventory.privateReview.candidates.find(x=>stamp.fingerprints.includes(x.id));
 await test('original issu des archives retrouvé exactement',async()=>{const r=await resolveCandidate(seed,files,stamp,candidate);return await hash(r.raw)===idA&&r.trace.gaps.length===0&&!r.referenceApproved});
 await test('original indépendant retrouvé exactement',async()=>{const r=await resolveCandidate(seed,files,stamp,independent);return await hash(r.raw)===independent.id&&!r.activePrescription});
 await test('archive historique originale lisible sans modification',async()=>{const r=await resolveCandidate(seed,files,stamp,{...candidate,source:'cyclocoach'});return await hash(r.raw)===idA});
 await test('aucune substitution d’une référence absente',()=>reject(()=>resolveCandidate(seed,files,stamp,{...candidate,id:'f'.repeat(64)})));
 await test('bornes de référence divergentes refusées',()=>reject(()=>resolveCandidate(seed,files,stamp,{...candidate,observedElapsedS:candidate.observedElapsedS+1})));
 await test('original indépendant altéré refusé',()=>{const fs=[...files];fs[stamp.fingerprints.indexOf(independent.id)]=new Blob([a]);return reject(()=>resolveCandidate(seed,fs,stamp,independent))});
 await test('diagnostic sans coordonnées, FIT ou empreinte',async()=>{const p=originalSummary(await resolveCandidate(seed,files,stamp,candidate));return !Object.hasOwn(p,'raw')&&!Object.hasOwn(p,'trace')&&!JSON.stringify(p).includes(idA)&&!p.fullSessionReplayProven});
 await test('interruption refuse l’original',()=>reject(()=>resolveCandidate(seed,files,stamp,candidate,{active:()=>false})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
