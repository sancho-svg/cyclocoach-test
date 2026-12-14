import {inspectLocalFit} from '../banc-r5-fit/fit-preview.mjs';
import {readFIT,records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {compareFitMetadata} from './audit.mjs';
const inRange=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
const ratio=(a,b)=>b?Math.round(a/b*10000)/100:null;
const check=(x,m)=>{if(!x)throw Error(m)};
const counter=()=>({valid:0,absent:0,outOfRange:0,validWhileMoving:0,min:null,max:null,sum:0});
function add(s,v,min,max,moving){
 if(v===null||v===undefined){s.absent++;return;}
 if(!inRange(v,min,max)){s.outOfRange++;return;}
 s.valid++;if(moving)s.validWhileMoving++;s.sum+=v;s.min=s.min===null?v:Math.min(s.min,v);s.max=s.max===null?v:Math.max(s.max,v);
}
function finish(s,n,m){const {sum,...rest}=s;return {...rest,mean:s.valid?Math.round(sum/s.valid*100)/100:null,validPctRecords:ratio(s.valid,n),validPctMovingRecords:ratio(s.validWhileMoving,m)};}
export function summarizeRecords(rows){
 check(Array.isArray(rows)&&rows.length>0&&rows.length<=1000000,'Relevés FIT invalides');
 const hr=counter(),cad=counter();let previous=-1,missingTime=0,duplicates=0,largestGapSeconds=null,moving=0,zeroCadence=0,positiveCadence=0,both=0,bothMoving=0,unknownSpeed=0;
 for(const r of rows){
  check(r&&typeof r==='object','Relevé FIT invalide');
  if(r.time===null||r.time===undefined)missingTime++;else{check(Number.isSafeInteger(r.time)&&r.time>=0&&r.time>=previous,'Chronologie FIT invalide');if(previous>=0){const gap=r.time-previous;if(!gap)duplicates++;largestGapSeconds=Math.max(largestGapSeconds??0,gap);}previous=r.time;}
  const speedValid=inRange(r.speed,0,180),isMoving=speedValid&&r.speed>=5.4;
  if(!speedValid)unknownSpeed++;if(isMoving)moving++;
  add(hr,r.hr,25,250,isMoving);add(cad,r.cadence,0,220,isMoving);
  if(r.cadence===0)zeroCadence++;else if(inRange(r.cadence,1,220))positiveCadence++;
  if(inRange(r.hr,25,250)&&inRange(r.cadence,0,220)){both++;if(isMoving)bothMoving++;}
 }
 return {recordCount:rows.length,missingTime,duplicates,largestGapSeconds,movingRecords:moving,unknownSpeedRecords:unknownSpeed,heart:finish(hr,rows.length,moving),cadence:{...finish(cad,rows.length,moving),zeroCadence,positiveCadence},bothRecords:both,bothMovingRecords:bothMoving,limits:'Statistiques par relevé, non pondérées par durée. Une cadence zéro FIT est une valeur enregistrée, pas une preuve de liaison ANT+. Aucun appariement avec les lignes G2.'};
}
export async function inspectDuraFit(bytes,{active=()=>true}={}){
 check(bytes instanceof Uint8Array,'FIT requis');
 // Single private copy for both decoding passes; caller cannot substitute bytes between them.
 const privateBytes=bytes.slice(),preview=await inspectLocalFit(privateBytes,{active});
 check(active()&&preview.crcVerified===true,'CRC FIT non attesté ou lecture interrompue');
 const observation=summarizeRecords(records(readFIT(privateBytes.buffer)));
 check(active(),'Lecture interrompue');
 check(observation.recordCount===preview.recordCount&&observation.missingTime===preview.missingTime&&observation.duplicates===preview.duplicates,'Métadonnées FIT divergentes');
 return {preview,observation,duraProtocolVerified:false,learningEligible:false,persisted:false};
}
export async function reviewDuraFit(review,bytes,options){const fit=await inspectDuraFit(bytes,options);return {metadata:compareFitMetadata(review,fit.preview),observation:fit.observation,physicalSynchronizationProven:false,associationAuthorized:false,duraProtocolVerified:false,learningEligible:false,persisted:false};}
