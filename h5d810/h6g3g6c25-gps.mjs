import {prepare as previous} from './h6g3g6c24-offline.mjs';
import {initialGPS as oldInitial,updateGPS as oldUpdate,lose as oldLose,safeGPS as oldSafe,preview as oldPreview,readFix,MAX_ACCURACY,MAX_AGE} from './h6g3g6c22-gps.mjs';
export const VERSION='H6-G3G6.C2.5';
export const initialGPS=()=>({...oldInitial(),lastTimestamp:null,started:false,nearStart:false,valid:0,offlineValid:0,onlineValid:0,beforeStart:0,losses:0,recoveries:0,signalGap:false,capEver:false,stale:0,watchRestarts:0});
export function updateGPS(m,s,p,now,offline=false){
 const f=readFix(m,p,now);
 if(!f||(s.lastTimestamp!==null&&f.t<=s.lastTimestamp))return {...s,received:s.received+1,uncertain:s.uncertain+1,stale:s.stale+1};
 let n=oldUpdate(m,s,p,now);n.lastTimestamp=f.t;
 if(f.acc>MAX_ACCURACY){return {...n,signalGap:true,losses:s.losses+Number(!s.signalGap&&!!s.fix)};}
 n={...n,valid:s.valid+1,offlineValid:s.offlineValid+Number(offline),onlineValid:s.onlineValid+Number(!offline),signalGap:false,recoveries:s.recoveries+Number(s.signalGap),capEver:s.capEver||n.capState==='estime'};
 const associated=n.status==='sur_trace'||n.status==='arret';
 // A stationary fix near the start is not a departure. Require successive associated fixes and actual movement.
 const delta=s.fix?Math.hypot(f.xy[0]-s.fix.xy[0],f.xy[1]-s.fix.xy[1]):0;
 const moved=associated&&s.nearStart&&s.fix&&f.t-s.fix.t<=MAX_AGE&&delta>=Math.max(8,f.acc+s.fix.acc)&&n.capState==='estime'&&n.km>s.km;
 n.started=s.started||!!moved;n.nearStart=s.nearStart||associated;
 if(!n.started&&(n.status==='hors_trace'||n.status==='progression_incertaine'||n.status==='progression_ambigue')){n.beforeStart=s.beforeStart+1;n.off=s.off;n.status='avant_depart_hors_trace';n.km=null;n.nearStart=false;n.clockUncertain=s.clockUncertain;}
 // Do not infer the elapsed training time through a signal gap; GPS display can recover independently.
 return n;
}
export function lose(s,status='signal_perdu'){const n=oldLose(s,status);return {...n,signalGap:true,losses:s.losses+Number(!s.signalGap&&!!s.fix)};}
export function tick(s,now,watchSince=null){if(s.fix&&now-s.fix.t>MAX_AGE)return lose(s);if(s.status==='attente'&&Number.isFinite(watchSince)&&now-watchSince>MAX_AGE)return lose(s,'delai_depasse');return s;}
export function preview(m,s){return s.started?oldPreview(m,s):null;}
export function safeGPS(s,active){return {...oldSafe(s,active),positionsValides:s.valid,positionsValidesHorsReseauDeclare:s.offlineValid,positionsValidesAvecReseauDeclare:s.onlineValid,positionsAvantDepartNonAssociees:s.beforeStart,departObserve:s.started,pertesSignal:s.losses,reprisesSignal:s.recoveries,capFiableObserve:s.capEver,positionsAnciennesOuInvalides:s.stale,redemarragesReception:s.watchRestarts,receptionHorsReseauObservee:s.offlineValid>0,validationNavigation:false,horsLigneValide:false};}
export const canResume=(wanted,visible,active,permission)=>wanted&&visible&&!active&&permission==='granted';
export const retryDue=(active,s,now,since)=>active&&s.status!=='autorisation_refusee'&&(!s.fix||now-s.fix.t>MAX_AGE)&&now-since>=30000;
export async function prepare(storage,options={}){const x=await previous(storage,options);x.report.version=VERSION;return x;}
