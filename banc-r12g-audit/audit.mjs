// R12G — structural audit of R12F exports, not independent GPS truth.
const ck=(ok,code)=>{if(!ok)throw Error(code)};
const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===k.split('|').sort().join('|');
const n=x=>Number.isSafeInteger(x)&&x>=0&&x<=1000000;
const counts=(o,k)=>keys(o,k)&&Object.values(o).every(n);
const sum=o=>Object.values(o).reduce((a,b)=>a+b,0);
const falseFlags=(o,a)=>a.every(k=>o[k]===false);
const reasonKeys='coordinate-invalid|clock-invalid|timestamp-invalid|future-fix|stale-fix|accuracy-invalid|accuracy-insufficient|timestamp-non-increasing|gps-jump|unclassified';
const statusKeys='off-trace|ambiguous|rejoin-review|progress-review|acquiring|reacquiring|matched-shadow|unclassified';
export function auditR12F(d,expectedNames){
 ck(keys(d,'version|cache|tests|traceStatus|replay|live|bankStop|networkAtEnd|interrupted|originalFileModified|coordinatesExported|routeGuidanceActive|gpsAccuracyValidated|exportedOnline')&&d.version==='R12F-v1','schema');
 ck(typeof d.networkAtEnd==='boolean'&&typeof d.interrupted==='boolean'&&typeof d.exportedOnline==='boolean'&&falseFlags(d,['originalFileModified','coordinatesExported','routeGuidanceActive','gpsAccuracyValidated']),'flags');
 const c=d.cache,t=d.tests;
 ck(keys(c,'version|ok|passed|total')&&c.version===d.version&&c.ok===true&&c.passed===11&&c.total===11,'cache');
 ck(Array.isArray(expectedNames)&&expectedNames.length===63&&new Set(expectedNames).size===63&&expectedNames.every(x=>typeof x==='string'),'witness-list');
 ck(keys(t,'checks|passed|total')&&t.passed===63&&t.total===63&&Array.isArray(t.checks)&&t.checks.length===63&&t.checks.every((x,i)=>keys(x,'name|ok')&&x.name===expectedNames[i]&&x.ok===true),'witnesses');
 ck(d.traceStatus==='replay-complete','replay-not-complete');
 const r=d.replay;
 ck(keys(r,'schema|windows|observations|matched|ambiguous|offTrace|review|rejected|acquiring|syntheticPositions|gpsAccuracyValidated|originalModified|coordinatesExported|routeGuidanceActive|recalculationActive')&&r.schema==='R12B-geometric-replay-v1'&&r.syntheticPositions===true&&falseFlags(r,['gpsAccuracyValidated','originalModified','coordinatesExported','routeGuidanceActive','recalculationActive']),'replay-schema');
 ck(['windows','observations','matched','ambiguous','offTrace','review','rejected','acquiring'].every(k=>n(r[k]))&&r.windows>=1&&r.windows<=3&&r.observations>=2*r.windows&&r.observations<=61*r.windows&&r.matched+r.ambiguous+r.offTrace+r.review+r.rejected+r.acquiring===r.observations,'replay-counts');
 const l=d.live;
 if(l===null){ck(d.bankStop===null,'stop-without-start');return {schema:'R12G-audit-v1',status:'replay-only',replayObservations:r.observations,replayMatched:r.matched,liveCallbacks:null,liveAccepted:null,liveRejected:null,liveReasons:null,independentGPSVerification:false,guidanceValidated:false,coordinatesExported:false}}
 ck(keys(l,'schema|started|running|stopReason|callbacks|staleTimeouts|permissionErrors|unavailableErrors|timeoutErrors|otherErrors|matching|coordinatesExported|routeGuidanceActive|recalculationActive|gpsAccuracyValidated|originalModified')&&l.schema==='R12E-live-shadow-v1'&&l.started===true&&l.running===false&&falseFlags(l,['coordinatesExported','routeGuidanceActive','recalculationActive','gpsAccuracyValidated','originalModified']),'live-schema');
 ck(['callbacks','staleTimeouts','permissionErrors','unavailableErrors','timeoutErrors','otherErrors'].every(k=>n(l[k]))&&l.permissionErrors<=1,'live-counts');
 const stops={'user-stop':['user-stop','test-duration','start-error'],'conditions-changed':['conditions-changed','page-hidden',null],'permission-denied':[null],'duration-limit':[null],'clock-invalid':[null],'watch-error':[null]};
 ck(Object.hasOwn(stops,l.stopReason)&&stops[l.stopReason].includes(d.bankStop)&&(l.stopReason!=='conditions-changed'||d.interrupted===true)&&(l.stopReason!=='permission-denied'||l.permissionErrors===1)&&(l.stopReason==='permission-denied'||l.permissionErrors===0),'stop');
 const m=l.matching;
 ck(keys(m,'schema|accepted|rejected|ambiguous|offTrace|confirmed|review|coordinatesExported|routeGuidanceActive|recalculationActive|positionProven|quality')&&m.schema==='R12A-shadow-summary-v1'&&falseFlags(m,['coordinatesExported','routeGuidanceActive','recalculationActive','positionProven'])&&['accepted','rejected','ambiguous','offTrace','confirmed','review'].every(k=>n(m[k]))&&m.accepted+m.rejected===l.callbacks,'matching');
 const q=m.quality;
 ck(keys(q,'schema|rejectedByReason|acceptedByStatus|countsConsistent|classification|thresholdsExperimental|coordinatesExported|rawMeasurementsExported|gpsAccuracyValidated')&&q.schema==='R12E-quality-v1'&&q.countsConsistent===true&&q.classification==='first-failed-guard'&&q.thresholdsExperimental===true&&falseFlags(q,['coordinatesExported','rawMeasurementsExported','gpsAccuracyValidated']),'quality');
 const a=q.acceptedByStatus,b=q.rejectedByReason;
 ck(counts(a,statusKeys)&&counts(b,reasonKeys)&&sum(a)===m.accepted&&sum(b)===m.rejected&&a['off-trace']===m.offTrace&&a.ambiguous===m.ambiguous&&a['matched-shadow']===m.confirmed&&a['rejoin-review']+a['progress-review']===m.review,'quality-counts');
 const clean=!d.interrupted&&!d.networkAtEnd&&l.stopReason==='user-stop'&&l.permissionErrors+l.unavailableErrors+l.timeoutErrors+l.otherErrors===0;
 return {schema:'R12G-audit-v1',status:clean?'coherent-offline':'coherent-review',replayObservations:r.observations,replayMatched:r.matched,liveCallbacks:l.callbacks,liveAccepted:m.accepted,liveRejected:m.rejected,liveOffTrace:m.offTrace,liveMatched:m.confirmed,liveReasons:{...b},liveStatuses:{...a},acceptancePercent:l.callbacks?100*m.accepted/l.callbacks:null,firstFailedGuardOnly:true,independentGPSVerification:false,guidanceValidated:false,coordinatesExported:false};
}
