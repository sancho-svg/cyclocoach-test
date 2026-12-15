import {partitionHeart,verifyPartition,summarizeLocal} from './partition.mjs';
import {analyzeHeart} from '../banc-r8n-indice/load.mjs';
function runNewTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const p={rest:50,threshold:150,max:180},epoch=631065600000,t=(iso)=>(Date.parse(iso)-epoch)/1000;
 const start=t('2026-12-13T22:59:58Z'),make=(s=start,hrs=[115,115,115,115,115],mode='strict',windows=[[s,s+hrs.length-1]])=>({m:[{global:18,fields:{2:s,7:(hrs.length-1)*1000,8:(hrs.length-1)*1000}},...hrs.map((hr,i)=>({global:20,fields:{253:s+i,3:hr}}))],gate:{mode,windows}});
 const get=(x=make(),ordered=true)=>{let r=partitionHeart(x.m,x.gate,ordered,p),ref=analyzeHeart(x.m,x.gate,ordered,p);verifyPartition(r,ref,p);return r};
 check('Minuit local : deux secondes de chaque côté',()=>{let r=get();return r.parts.length===2&&r.parts[0].date==='2026-12-13'&&r.parts[1].date==='2026-12-14'&&r.parts.every(a=>a.inRangeSeconds===2&&a.reserveNumerator===260)});
 check('Fin exactement à minuit : une seule journée',()=>get(make(start,[115,115,115])).parts.length===1);
 check('Début exactement à minuit : nouvelle journée',()=>get(make(start+2,[115,115])).parts[0].date==='2026-12-14');
 check('Heure d’été : minuit à 22 h UTC',()=>{let r=get(make(t('2026-07-14T21:59:59Z'),[115,115,115]));return r.parts[0].date==='2026-07-14'&&r.parts[1].date==='2026-07-15'});
 check('FC variable : répartition des valeurs, pas prorata de durée',()=>{let r=get(make(start,[50,50,50,180,180]));return r.parts[0].reserveNumerator===0&&r.parts[1].reserveNumerator===390});
 check('FC manquante : secondes observées distinctes des secondes cardiaques',()=>{let r=get(make(start,[115,undefined,115,115,115]));return r.parts[0].observedSeconds===2&&r.parts[0].heartSeconds===0&&r.parts[1].inRangeSeconds===2});
 check('FC hors référence non intégrée',()=>{let r=get(make(start,[35,35,35,220,220]));return r.result.heartSeconds===4&&r.result.inRangeSeconds===1});
 check('Pause exclue',()=>{let r=get(make(start,[115,115,115,115,115],'strict',[[start,start+1],[start+3,start+4]]));return r.result.observedSeconds===2&&r.parts.every(x=>x.inRangeSeconds===1)});
 check('Absence de chronomètre : partition vide',()=>get(make(start,[115,115,115],'declared-only',[])).parts.length===0);
 check('Chronologie non qualifiée : aucune ventilation',()=>get(make(),false).parts.length===0);
 check('Horodatage dupliqué : exclusion identique à R8N',()=>{let x=make();x.m[2].fields[253]=start;return get(x).result.observedSeconds===2});
 check('Partition falsifiée refusée',()=>{let x=make(),r=get(x);r.parts[0].reserveNumerator++;return reject(()=>verifyPartition(r,analyzeHeart(x.m,x.gate,true,p),p))});
 check('Sommes de référence exactes sur 120 secondes',()=>{let r=get(make(start,Array(121).fill(115)));return r.result.inRangeSeconds===120&&r.parts.reduce((s,a)=>s+a.reserveNumerator,0)===15600});
 const inv=()=>({zone:'Europe/Paris',activities:1,rows:Array.from({length:43},(_,i)=>({date:new Date(Date.parse('2026-12-15T00:00:00Z')+(i-42)*86400000).toISOString().slice(0,10),overlaps:i===40||i===41?1:0,status:'unknown',dayClosed:false}))});
 const entry=()=>{const x=make();return {id:'1',kind:'road',mode:'strict',partition:get(x),reference:analyzeHeart(x.m,x.gate,true,p)}};
 check('Synthèse locale : aucune charge nulle inventée pour un jour absent',()=>{let r=summarizeLocal([entry()],inv(),p);return Object.keys(r.rows[0].groups).length===0&&r.rows[40].groups['road/strict'].equivalentMinutes===1/60&&!r.coveragePerDayKnown});
 check('Mesure hors inventaire refusée',()=>{let i=inv();i.rows[40].overlaps=0;return reject(()=>summarizeLocal([entry()],i,p))});
 check('Aucune prescription, aucune forme ni récupération déduites',()=>{let r=summarizeLocal([entry()],inv(),p);return !r.fitnessEstimated&&!r.fatigueEstimated&&!r.recoveryEstimated&&!r.activePrescription&&r.confirmedDays===0});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export {runNewTests};
