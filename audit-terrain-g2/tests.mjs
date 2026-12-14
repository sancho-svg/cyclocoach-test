import {analyzeG2,compareFitMetadata} from './audit.mjs';
import {UnifiedRows} from '../terrain-guide-g2/unified.mjs';
const T=1800000000000;
function fixture(){
 const u=new UnifiedRows();for(let i=0;i<=6;i++){const t=i*1000;u.sample({elapsedMs:t,utcMs:T+t,mono:t,latest:{sample:{classification:i===0?'unknown':i===6?'still':'moving',nativeKmh:i===6?0:18,estimatedKmh:null,accuracy:5,altitude:100,altitudeAccuracy:5,ageMs:0}},lastGps:t,heart:{linked:true,valid:i>=1,value:130},cadence:{linked:i!==3,valid:i>=2&&i!==3&&i!==6,value:90},screenHeld:true});}
 return {version:'Terrain-guide-G2',elapsedMs:6500,startedAt:new Date(T).toISOString(),endedAt:new Date(T+6500).toISOString(),reason:'Arrêt volontaire',cache:{ok:true,passed:7,total:7},gps:{accepted:7,rejected:0,errors:0},ble:{bothObservedAt:u.bothObservedAt,counts:{heart:{connections:1,notifications:6},cadence:{connections:2,notifications:3}},rowsTruncated:false},rows:u.rows,phase:'roulage-1',guideEvents:[{type:'phase-observee',id:'acquisition',elapsedMs:1000},{type:'consigne',id:'roulage-1',elapsedMs:1000}],events:[{type:'depart',elapsedMs:0,detail:'hors connexion'},{type:'ble-cadence',elapsedMs:3000,detail:{name:'Perte GATT',detail:''}},{type:'fin',elapsedMs:6501,detail:'Arrêt volontaire'}],networkAtStart:false,networkAtExport:true,batteryStart:80,batteryEnd:79};
}
const fit=()=>({schema:'R5-fit-preview-v1',metadataSource:'decoded-fit',crcVerified:true,startMs:T+2000,endMs:T+6000,elapsedSeconds:4,timerSeconds:3,distanceMeters:22,recordCount:5});
export function runTests(){const checks=[];function check(name,f){try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}}function rejects(f){try{f();return false}catch{return true}}
 check('Diagnostic produit par UnifiedRows G2',()=>analyzeG2(fixture()).status==='diagnostic-coherent');
 check('Sept créneaux, cinq mouvements qualifiés',()=>{let a=analyzeG2(fixture());return a.coverage.observedBuckets===7&&a.gps.moving===5&&a.gps.still===1&&a.gps.unknown===1});
 check('FC valide : six lignes',()=>analyzeG2(fixture()).ble.heart.valid===6);
 check('Cadence valide en mouvement : trois lignes',()=>{let a=analyzeG2(fixture());return a.ble.cadence.validWhileMoving===3&&a.ble.cadence.validPctQualifiedMoving===60});
 check('Absence cadence à l’arrêt distinguée',()=>analyzeG2(fixture()).ble.cadence.linkedWithoutValue===3);
 check('Coupure GATT distincte d’une mesure absente',()=>{let a=analyzeG2(fixture());return a.ble.cadence.gattLossEvents===1&&a.ble.cadence.unlinked===1});
 check('Premier témoin simultané',()=>analyzeG2(fixture()).both.firstMs===2000);
 check('Deux capteurs valides : trois lignes en mouvement',()=>analyzeG2(fixture()).both.qualifiedMoving===3);
 check('Batterie : un point',()=>analyzeG2(fixture()).batteryChangePoints===1);
 check('Export en ligne après arrêt permis',()=>analyzeG2(fixture()).issues.length===0);
 check('Réseau pendant la séance signalé',()=>{let d=fixture();d.events.splice(1,0,{type:'reseau',elapsedMs:2000,detail:'connecté'});return analyzeG2(d).issues.some(x=>x.includes('Réseau'))});
 check('Créneau manquant non inventé',()=>{let d=fixture();d.rows.splice(3,1);let a=analyzeG2(d);return a.coverage.missingBuckets===1&&a.gps.moving===4});
 check('Ligne dupliquée refusée',()=>{let d=fixture();d.rows.splice(2,0,d.rows[2]);return rejects(()=>analyzeG2(d))});
 check('Cadence zéro ne devient pas mesure valide',()=>{let d=fixture();d.rows[3].cadenceRpm=0;return rejects(()=>analyzeG2(d))});
 check('FC validée sans lien refusée',()=>{let d=fixture();d.rows[1].heartLinked=false;return rejects(()=>analyzeG2(d))});
 check('Position ancienne ne qualifie pas le mouvement',()=>{let d=fixture();d.rows[1].ageMs=4100;let a=analyzeG2(d);return a.gps.moving===4&&a.gps.unknown===2});
 check('Position future ne qualifie pas le mouvement',()=>{let d=fixture();d.rows[1].ageMs=-1;return analyzeG2(d).gps.moving===4});
 check('Journal tronqué signalé',()=>{let d=fixture();d.ble.rowsTruncated=true;return analyzeG2(d).issues.some(x=>x.includes('tronqué'))});
 check('Horloge divergente signalée',()=>{let d=fixture();d.rows[4].utcMs+=1000;return analyzeG2(d).gps.clockSpreadMs===1000&&analyzeG2(d).issues.some(x=>x.includes('horloge'))});
 check('Guide non terminé : état conservé',()=>{let a=analyzeG2(fixture());return a.guide.completed.length===1&&a.guide.finalPhase==='roulage-1'});
 check('Transition incohérente refusée',()=>{let d=fixture();d.guideEvents[1].id='suite';return rejects(()=>analyzeG2(d))});
 check('Sauvegarde non finalisée signalée',()=>{let d=fixture();delete d.endedAt;d.reason=null;return analyzeG2(d).issues.includes('Enregistrement non finalisé')});
 check('Cache non vérifié refusé',()=>{let d=fixture();d.cache.passed=6;return rejects(()=>analyzeG2(d))});
 check('FIT CRC non attesté refusé',()=>{let f=fit();f.crcVerified=false;return rejects(()=>compareFitMetadata(analyzeG2(fixture()),f))});
 check('FIT démarrage différé : recouvrement déclaré seulement',()=>{let a=compareFitMetadata(analyzeG2(fixture()),fit());return a.reportedStartDifferenceMs===2000&&a.reportedOverlapMs===4000&&!a.associationAuthorized&&!a.clockSynchronizationProven});
 check('Aucune preuve ANT+, aucun apprentissage, aucune distance G2',()=>{let a=analyzeG2(fixture());return !a.duraProtocolVerified&&!a.learningEligible&&!a.distanceComparable&&!a.persisted});
 check('FIT sans recouvrement non apparié',()=>{let f=fit();f.startMs+=10000;f.endMs+=10000;let a=compareFitMetadata(analyzeG2(fixture()),f);return a.reportedOverlapMs===0&&!a.associationAuthorized});
 return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length};
}
