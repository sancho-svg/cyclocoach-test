// G2 review: read-only, no persistence, no network, no coordinate reconstruction.
const finite=Number.isFinite, int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const phases=['acquisition','roulage-1','arret-1','roulage-2','arret-2','suite'];
const ratio=(a,b)=>b?Math.round(a/b*10000)/100:null;
const check=(x,m)=>{if(!x)throw Error(m)};
const iso=s=>typeof s==='string'&&s.length<=40&&finite(Date.parse(s))?Date.parse(s):null;
const inRange=(v,a,b)=>finite(v)&&v>=a&&v<=b;
const channel=(r,k)=>{const hr=k==='heart',v=r[hr?'heartBpm':'cadenceRpm'],linked=r[k+'Linked'],valid=r[k+'Valid'];check(typeof linked==='boolean'&&typeof valid==='boolean'&&(!valid?v===null:linked&&inRange(v,hr?25:15,hr?250:220)),'Mesure BLE incohérente : '+k);return {linked,valid,v};};
const stats=()=>({observed:0,linked:0,valid:0,linkedWithoutValue:0,unlinked:0,validWhileMoving:0,firstValidMs:null,lastValidMs:null,longestObservedMissingBuckets:0});
export function analyzeG2(d){
 check(d?.version==='Terrain-guide-G2','Version G2 requise');
 check(int(d.elapsedMs,0,86400000)&&Array.isArray(d.rows)&&d.rows.length<=5401,'Durée ou nombre de relevés invalide');
 check(d.cache?.ok===true&&d.cache.passed===7&&d.cache.total===7,'Cache G2 non attesté');
 check(d.gps&&['accepted','rejected','errors'].every(k=>int(d.gps[k],0,10000000)),'Compteurs GPS invalides');
 check(d.ble&&typeof d.ble.rowsTruncated==='boolean'&&['heart','cadence'].every(k=>d.ble.counts?.[k]&&['connections','notifications'].every(p=>int(d.ble.counts[k][p],0,10000000))),'Compteurs BLE invalides');
 check(typeof d.networkAtStart==='boolean'&&Array.isArray(d.events)&&d.events.length<=2000&&Array.isArray(d.guideEvents)&&d.guideEvents.length<=10,'Métadonnées invalides');
 const start=iso(d.startedAt),end=iso(d.endedAt),issues=[];
 check(start!==null,'Date de départ invalide');if(end===null||typeof d.reason!=='string')issues.push('Enregistrement non finalisé');
 if(end!==null&&end<start)issues.push('Horloge murale inversée');
 if(d.elapsedMs>5401000)issues.push('Durée au-delà de la limite nominale');
 if(d.ble.rowsTruncated)issues.push('Journal de mesures tronqué');
 if(d.networkAtStart||d.events.some(e=>e?.type==='reseau'&&e.detail==='connecté'))issues.push('Réseau actif pendant la séance');
 if(d.events.length===2000)issues.push('Journal des événements potentiellement plafonné');
 const orderedEvents=d.events.every((e,i)=>e&&typeof e.type==='string'&&int(e.elapsedMs,0,d.elapsedMs+1000)&&(!i||e.elapsedMs>=d.events[i-1].elapsedMs));
 check(orderedEvents,'Chronologie événements invalide');
 let last=-1,previousMs=-1,missingRun={heart:0,cadence:0},gps={moving:0,still:0,unknown:0,withFreshSpeed:0,staleOrUncertainAge:0},ble={heart:stats(),cadence:stats()},both=0,bothMoving=0,firstBoth=null,screenMissing=0,offsetMin=Infinity,offsetMax=-Infinity;
 for(const r of d.rows){
  check(r&&int(r.second,0,5400)&&int(r.elapsedMs,0,d.elapsedMs)&&Math.floor(r.elapsedMs/1000)===r.second&&r.second>last&&r.elapsedMs>previousMs&&int(r.utcMs,0,8640000000000000),'Chronologie relevés invalide');
  check(['moving','still','unknown'].includes(r.classification)&&typeof r.screenHeld==='boolean','État GPS ou écran invalide');
  check(r.nativeKmh===null||inRange(r.nativeKmh,0,90),'Vitesse native invalide');
  check(r.accuracy===null||inRange(r.accuracy,Number.MIN_VALUE,30),'Précision GPS invalide');
  check(r.ageMs===null||finite(r.ageMs),'Âge GPS invalide');
  const fresh=inRange(r.ageMs,0,4000)&&r.nativeKmh!==null&&r.accuracy!==null;
  if(fresh)gps.withFreshSpeed++;else gps.staleOrUncertainAge++;
  const moving=fresh&&r.classification==='moving'&&r.nativeKmh>=5.4&&r.accuracy<=15;
  const still=fresh&&r.classification==='still'&&r.nativeKmh<=1.44&&r.accuracy<=12;
  gps[moving?'moving':still?'still':'unknown']++;
  if(!r.screenHeld)screenMissing++;
  const h=channel(r,'heart'),c=channel(r,'cadence');
  for(const [k,v] of [['heart',h],['cadence',c]]){const s=ble[k];s.observed++;if(v.linked)s.linked++;else s.unlinked++;if(v.valid){s.valid++;if(moving)s.validWhileMoving++;if(s.firstValidMs===null)s.firstValidMs=r.elapsedMs;s.lastValidMs=r.elapsedMs;missingRun[k]=0;}else{if(v.linked)s.linkedWithoutValue++;missingRun[k]=r.second===last+1?missingRun[k]+1:1;s.longestObservedMissingBuckets=Math.max(s.longestObservedMissingBuckets,missingRun[k]);}}
  if(h.valid&&c.valid){both++;if(moving)bothMoving++;if(firstBoth===null)firstBoth=r.elapsedMs;}
  const offset=r.utcMs-r.elapsedMs;offsetMin=Math.min(offsetMin,offset);offsetMax=Math.max(offsetMax,offset);last=r.second;previousMs=r.elapsedMs;
 }
 const buckets=Math.min(5401,Math.floor(d.elapsedMs/1000)+1),missing=Math.max(0,buckets-d.rows.length);
 if(missing)issues.push('Créneaux d’une seconde non observés');
 if(screenMissing)issues.push('Anti-veille non attestée sur certains relevés');
 if(d.ble.bothObservedAt!==firstBoth)issues.push('Premier témoin simultané divergent');
 if(d.rows.length&&offsetMax-offsetMin>250)issues.push('Variation horloge UTC / monotone supérieure à 250 ms');
 let phaseIndex=0,prev=-1;
 for(let i=0;i<d.guideEvents.length;i+=2){const a=d.guideEvents[i],b=d.guideEvents[i+1];check(a?.type==='phase-observee'&&b?.type==='consigne'&&a.id===phases[phaseIndex]&&b.id===phases[phaseIndex+1]&&int(a.elapsedMs,0,d.elapsedMs)&&a.elapsedMs===b.elapsedMs&&a.elapsedMs>=prev,'Transitions du guidage incohérentes');prev=a.elapsedMs;phaseIndex++;}
 check(d.phase===phases[phaseIndex],'Phase finale incohérente');
 for(const k of ['heart','cadence']){const s=ble[k];s.validPctObserved=ratio(s.valid,s.observed);s.validPctQualifiedMoving=ratio(s.validWhileMoving,gps.moving);s.connections=d.ble.counts[k].connections;s.validNotifications=d.ble.counts[k].notifications;s.gattLossEvents=d.events.filter(e=>e.type==='ble-'+k&&e.detail?.name==='Perte GATT').length;if(s.valid&&(!s.connections||!s.validNotifications))issues.push('Compteurs '+k+' divergents');}
 const battery=inRange(d.batteryStart,0,100)&&inRange(d.batteryEnd,0,100)?d.batteryStart-d.batteryEnd:null;
 return {schema:'G2-review-v1',status:issues.length?'avec-reserves':'diagnostic-coherent',issues,startedAtMs:start,endedAtMs:end,elapsedMs:d.elapsedMs,stopReason:d.reason??null,coverage:{observedBuckets:d.rows.length,expectedBuckets:buckets,missingBuckets:missing,observedPct:ratio(d.rows.length,buckets)},gps:{...gps,reportedCounters:{...d.gps},clockSpreadMs:d.rows.length?offsetMax-offsetMin:null},ble,both:{observed:both,qualifiedMoving:bothMoving,firstMs:firstBoth,validPctQualifiedMoving:ratio(bothMoving,gps.moving)},guide:{completed:phases.slice(0,phaseIndex),finalPhase:d.phase},screenMissing,batteryChangePoints:battery,physicalSynchronizationProven:false,duraProtocolVerified:false,distanceComparable:false,learningEligible:false,persisted:false,limits:'Créneaux observés, non durée physique continue. Les capteurs valides peuvent être des dernières valeurs fraîches, pas une notification nouvelle par ligne. Aucune distance GPS G2 exportée. Aucun appariement avec FIT.'};
}
// Metadata comparison only. FIT preview must be obtained by the existing CRC-aware R5 decoder.
export function compareFitMetadata(review,fit){
 check(review?.schema==='G2-review-v1'&&fit?.schema==='R5-fit-preview-v1'&&fit.crcVerified===true&&fit.metadataSource==='decoded-fit','Témoin FIT R5 CRC vérifié requis');
 check(int(fit.startMs,0,8640000000000000)&&int(fit.endMs,fit.startMs,8640000000000000)&&finite(fit.elapsedSeconds)&&finite(fit.timerSeconds)&&fit.timerSeconds>0&&fit.timerSeconds<=fit.elapsedSeconds,'Durées FIT invalides');
 check(fit.endMs-fit.startMs===Math.round(fit.elapsedSeconds*1000),'Durées FIT contradictoires');
 const start=review.startedAtMs,end=review.endedAtMs;
 const overlap=end!==null&&end>=start?Math.max(0,Math.min(end,fit.endMs)-Math.max(start,fit.startMs)):null;
 return {schema:'G2-fit-metadata-v1',reportedOverlapMs:overlap,reportedStartDifferenceMs:fit.startMs-start,reportedEndDifferenceMs:end===null?null:fit.endMs-end,fitElapsedSeconds:fit.elapsedSeconds,fitTimerSeconds:fit.timerSeconds,fitDistanceMeters:inRange(fit.distanceMeters,0,3000000)?fit.distanceMeters:null,fitRecords:fit.recordCount,clockSynchronizationProven:false,associationAuthorized:false,phaseAttributionAuthorized:false,duraProtocolVerified:false,learningEligible:false,persisted:false,limits:'Horloges déclarées uniquement, pas de rapprochement seconde à seconde. G2 ne contient pas de distance.'};
}
