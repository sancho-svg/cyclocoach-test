import {auditR12F} from './audit.mjs';
import {runMatchingTests} from '../banc-r12a-gps/tests.mjs';
import {runReplayTests} from '../banc-r12b-gpx/tests.mjs';
import {runAcquisitionTests} from '../banc-r12e-qualite/acquisition-tests.mjs';
import {runQualityTests} from '../banc-r12e-qualite/tests.mjs';
export const names=()=>[...runMatchingTests().checks,...runReplayTests().checks,...runAcquisitionTests().checks,...runQualityTests().checks].map(x=>x.name);
export function fixture(){
 const checks=names().map(name=>({name,ok:true}));
 return {version:'R12F-v1',cache:{version:'R12F-v1',ok:true,passed:11,total:11},tests:{checks,passed:63,total:63},traceStatus:'replay-complete',replay:{schema:'R12B-geometric-replay-v1',windows:1,observations:10,matched:8,ambiguous:0,offTrace:0,review:0,rejected:0,acquiring:2,syntheticPositions:true,gpsAccuracyValidated:false,originalModified:false,coordinatesExported:false,routeGuidanceActive:false,recalculationActive:false},live:{schema:'R12E-live-shadow-v1',started:true,running:false,stopReason:'user-stop',callbacks:8,staleTimeouts:0,permissionErrors:0,unavailableErrors:0,timeoutErrors:0,otherErrors:0,matching:{schema:'R12A-shadow-summary-v1',accepted:6,rejected:2,ambiguous:0,offTrace:6,confirmed:0,review:0,coordinatesExported:false,routeGuidanceActive:false,recalculationActive:false,positionProven:false,quality:{schema:'R12E-quality-v1',rejectedByReason:{'coordinate-invalid':0,'clock-invalid':0,'timestamp-invalid':0,'future-fix':0,'stale-fix':0,'accuracy-invalid':0,'accuracy-insufficient':2,'timestamp-non-increasing':0,'gps-jump':0,unclassified:0},acceptedByStatus:{'off-trace':6,ambiguous:0,'rejoin-review':0,'progress-review':0,acquiring:0,reacquiring:0,'matched-shadow':0,unclassified:0},countsConsistent:true,classification:'first-failed-guard',thresholdsExperimental:true,coordinatesExported:false,rawMeasurementsExported:false,gpsAccuracyValidated:false}},coordinatesExported:false,routeGuidanceActive:false,recalculationActive:false,gpsAccuracyValidated:false,originalModified:false},bankStop:'user-stop',networkAtEnd:false,interrupted:false,originalFileModified:false,coordinatesExported:false,routeGuidanceActive:false,gpsAccuracyValidated:false,exportedOnline:false};
}
export function runAuditTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},get=f=>{let d=fixture();f?.(d);return auditR12F(d,names())},reject=f=>{try{get(f);return false}catch{return true}};
 check('R12G : rapport cohérent hors connexion',()=>{let a=get();return a.status==='coherent-offline'&&a.acceptancePercent===75&&a.liveReasons['accuracy-insufficient']===2&&!a.independentGPSVerification});
 check('R12G : cache ou version incorrects refusés',()=>reject(d=>d.cache.passed=10)&&reject(d=>d.version='other'));
 check('R12G : témoins falsifiés refusés',()=>reject(d=>d.tests.checks[0].name='other')&&reject(d=>d.tests.checks[0].ok=false)&&reject(d=>d.tests.checks.pop()));
 check('R12G : positions simulées non assimilées au GPS',()=>reject(d=>d.replay.syntheticPositions=false));
 check('R12G : total de replay incohérent refusé',()=>reject(d=>d.replay.matched++));
 check('R12G : bornes de fenêtres vérifiées',()=>reject(d=>d.replay.windows=4)&&reject(d=>d.replay.observations=62));
 check('R12G : GPS non démarré distinct du succès',()=>get(d=>{d.live=null;d.bankStop=null}).status==='replay-only');
 check('R12G : export en cours de surveillance refusé',()=>reject(d=>d.live.running=true));
 check('R12G : total des callbacks incohérent refusé',()=>reject(d=>d.live.callbacks++));
 check('R12G : recomptage des catégories indépendamment du drapeau',()=>reject(d=>d.live.matching.quality.rejectedByReason['accuracy-insufficient']--));
 check('R12G : statut accepté incohérent refusé',()=>reject(d=>d.live.matching.quality.acceptedByStatus['off-trace']--));
 check('R12G : compte négatif ou fractionnaire refusé',()=>reject(d=>d.live.matching.quality.rejectedByReason['gps-jump']=-1)&&reject(d=>d.live.staleTimeouts=0.5));
 check('R12G : champ imprévu potentiellement privé refusé',()=>reject(d=>d.live.matching.lat=49)&&reject(d=>d.live.matching.quality.rejectedByReason.private=0));
 check('R12G : aucune validation géographique induite',()=>reject(d=>d.gpsAccuracyValidated=true)&&reject(d=>d.live.routeGuidanceActive=true));
 check('R12G : reconnexion après export distincte de celle pendant GPS',()=>get(d=>d.exportedOnline=true).status==='coherent-offline'&&get(d=>{d.networkAtEnd=true;d.interrupted=true;d.live.stopReason='conditions-changed';d.bankStop='conditions-changed'}).status==='coherent-review');
 check('R12G : motif arrêt et permission cohérents',()=>reject(d=>d.live.stopReason='permission-denied')&&get(d=>{d.live.stopReason='permission-denied';d.bankStop=null;d.live.permissionErrors=1}).status==='coherent-review');
 check('R12G : aucun taux calculé sans callback',()=>get(d=>{d.live.callbacks=0;d.live.matching.accepted=0;d.live.matching.rejected=0;d.live.matching.offTrace=0;d.live.matching.quality.acceptedByStatus['off-trace']=0;d.live.matching.quality.rejectedByReason['accuracy-insufficient']=0}).acceptancePercent===null);
 check('R12G : aucune mutation ni export des témoins bruts',()=>{let d=fixture(),s=JSON.stringify(d),r=auditR12F(d,names());return JSON.stringify(d)===s&&!Object.hasOwn(r,'tests')&&!r.coordinatesExported});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
