import {cadenceStatus} from './status.mjs';
// Flux d'observation G2, isolé du stockage sportif et de la navigation.
const finite=x=>typeof x==='number'&&Number.isFinite(x);
export function sensorSample(v,kind){const linked=v?.linked===true;const raw=v?.value;const valid=linked&&v?.valid===true&&finite(raw)&&(kind==='heart'?raw>=25&&raw<=250:raw>=15&&raw<=220);return {linked,valid,value:valid?raw:null};}
export function gpsSample(latest,now,last){const s=latest?.sample;if(!s||!finite(now)||!finite(last)||now<last||now-last>4000)return {classification:'unknown',nativeKmh:null,estimatedKmh:null,accuracy:null,altitude:null,altitudeAccuracy:null,ageMs:null};return {classification:['still','moving'].includes(s.classification)?s.classification:'unknown',nativeKmh:finite(s.nativeKmh)?s.nativeKmh:null,estimatedKmh:finite(s.estimatedKmh)?s.estimatedKmh:null,accuracy:finite(s.accuracy)?s.accuracy:null,altitude:finite(s.altitude)?s.altitude:null,altitudeAccuracy:finite(s.altitudeAccuracy)?s.altitudeAccuracy:null,ageMs:finite(s.ageMs)?s.ageMs+now-last:null};}
export class UnifiedRows{
 constructor({max=5401}={}){this.max=max;this.rows=[];this.last=-1;this.truncated=false;this.bothObservedAt=null;this.duraEligible=false;}
 sample({elapsedMs,utcMs,mono,latest,lastGps,heart,cadence,screenHeld}){if(!finite(elapsedMs)||elapsedMs<0||!finite(utcMs))return null;const second=Math.floor(elapsedMs/1000);if(second<=this.last)return null;if(this.rows.length>=this.max){this.truncated=true;return null;}const h=sensorSample(heart,'heart'),c=sensorSample(cadence,'cadence');if(!h.linked||!c.linked)this.duraEligible=false;if(h.valid&&c.valid){this.duraEligible=true;if(this.bothObservedAt===null)this.bothObservedAt=elapsedMs;}const r={second,elapsedMs,utcMs,...gpsSample(latest,mono,lastGps),heartBpm:h.value,cadenceRpm:c.value,cadenceState:cadenceStatus(cadence),heartLinked:h.linked,cadenceLinked:c.linked,heartValid:h.valid,cadenceValid:c.valid,duraReady:this.duraEligible&&h.valid,screenHeld:screenHeld===true};this.rows.push(r);this.last=second;return r;}
}
// Le verrou ne vaut que pour les nouveaux bancs qui respectent ce même nom.
// Ne pas libérer tant qu'un appel GATT natif non résolu reste en cours.
export async function acquireLease(locks,name='cyclocoach-terrain-ble-owner-v1'){
 if(typeof locks?.request!=='function')throw Error('Verrou inter-onglets indisponible');let settle,release;const ready=new Promise((ok,no)=>settle={ok,no});const held=new Promise(ok=>release=ok);let task;
 try{task=locks.request(name,{ifAvailable:true,mode:'exclusive'},async lock=>{if(!lock){settle.no(Error('Un autre banc G2 utilise les ressources'));return;}settle.ok({release:()=>release()});await held;});Promise.resolve(task).catch(e=>settle.no(e));}catch(e){settle.no(e);}
 return ready;
}
export async function resolveAuthorized(bluetooth,storage,readRoles,findKnown){if(typeof bluetooth?.getDevices!=='function')throw Error('Reconnaissance automatique BLE indisponible');const roles=readRoles(storage);const devices=await bluetooth.getDevices();const heart=findKnown(devices,roles.heart),cadence=findKnown(devices,roles.cadence);if(!heart||!cadence||heart===cadence)throw Error('Deux autorisations mémorisées requises ; utiliser le banc BLE précédent à l’arrêt');return {heart,cadence};}
