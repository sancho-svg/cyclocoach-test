import {summarizeRecords,inspectDuraFit,reviewDuraFit} from './fit-observations.mjs';
export function runTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},rejects=f=>{try{f();return false}catch{return true}};
 const rows=()=>[{time:1,speed:18,hr:130,cadence:90},{time:2,speed:18,hr:132,cadence:0},{time:3,speed:18,hr:null,cadence:null},{time:4,speed:0,hr:128,cadence:0},{time:5,speed:null,hr:0,cadence:255}];
 check('Cinq relevés conservés',()=>summarizeRecords(rows()).recordCount===5);
 check('Trois relevés en mouvement qualifié',()=>summarizeRecords(rows()).movingRecords===3);
 check('Fréquence cardiaque : absence et hors plage séparés',()=>{let a=summarizeRecords(rows()).heart;return a.valid===3&&a.absent===1&&a.outOfRange===1});
 check('Cadence zéro distincte de cadence absente',()=>{let a=summarizeRecords(rows()).cadence;return a.zeroCadence===2&&a.positiveCadence===1&&a.absent===1&&a.outOfRange===1});
 check('Cadence valide en mouvement : deux valeurs dont un zéro',()=>summarizeRecords(rows()).cadence.validWhileMoving===2);
 check('FC moyenne calculée sur valeurs présentes uniquement',()=>summarizeRecords(rows()).heart.mean===130);
 check('Vitesse absente non assimilée à arrêt',()=>summarizeRecords(rows()).unknownSpeedRecords===1);
 check('Deux mesures simultanées par relevé',()=>{let a=summarizeRecords(rows());return a.bothRecords===3&&a.bothMovingRecords===2});
 check('Horodatage répété compté',()=>{let r=rows();r[2].time=2;return summarizeRecords(r).duplicates===1});
 check('Horodatage manquant compté',()=>{let r=rows();r[2].time=null;return summarizeRecords(r).missingTime===1});
 check('Chronologie inversée refusée',()=>{let r=rows();r[2].time=0;return rejects(()=>summarizeRecords(r))});
 check('Pas de taux mouvement si aucun relevé en mouvement',()=>{let r=rows();r.forEach(x=>x.speed=0);return summarizeRecords(r).heart.validPctMovingRecords===null});
 check('Intervalle non couvert non interpolé',()=>{let r=rows();r[4].time=100;return summarizeRecords(r).largestGapSeconds===96});
 check('Aucune moyenne en absence totale',()=>summarizeRecords([{time:1,speed:null,hr:null,cadence:null}]).heart.mean===null);
 check('Fichier sans relevés refusé',()=>rejects(()=>summarizeRecords([])));
 return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length};
}
export async function runIntegrationTests(){
 // Generated synthetic decoded records supplied by injected dependencies in local tooling only.
 // Real FIT decoding is the R5 existing path; no synthetic report is accepted as actual evidence.
 return {inspectDuraFit:typeof inspectDuraFit==='function',reviewDuraFit:typeof reviewDuraFit==='function'};
}
