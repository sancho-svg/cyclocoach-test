import {inspectLocalFit,MAX_BYTES} from '../banc-r5-fit/fit-preview.mjs';
import {describeRepeatability,POLICY} from '../banc-r7-cadences/repeatability.mjs';
import {inspectFineCadences} from './cohorts.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
export function describeFine(reports){
 const project=(r,groups)=>({...r,cadences:{...r.cadences,summary:{...r.cadences.summary,groups}}});
 // Validate provenance, chronological independence, and timer modes before stratification, even when empty.
 const baseline=describeRepeatability(reports.map(r=>project(r,[])));
 const strata=new Map();
 for(const r of reports){
  if(r.preview.kind!=='road'||!r.cadences.eligible||!['strict','provisional-interior'].includes(r.cadences.mode))continue;
  for(const g of r.cadences.summary.groups){
   check(Number.isFinite(g.gradeCell)&&g.gradeCell>=-.5&&g.gradeCell<=30&&Number.isInteger(g.gradeCell*2)&&Number.isInteger(g.hrCell)&&g.hrCell>=35&&g.hrCell<=220&&g.hrCell%5===0,'Cellule invalide');
   const key=g.gradeCell+'|'+g.hrCell;
   strata.set(key,{gradeCell:g.gradeCell,hrCell:g.hrCell});
  }
 }
 const candidates=[];
 for(const {gradeCell,hrCell} of strata.values()){
  const result=describeRepeatability(reports.map(r=>project(r,r.cadences.summary.groups.filter(g=>g.gradeCell===gradeCell&&g.hrCell===hrCell))));
  for(const x of result.candidates)candidates.push({...x,gradeFrom:gradeCell,gradeToExclusive:gradeCell+.5,heartFrom:hrCell,heartToExclusive:hrCell+5});
 }
 candidates.sort((a,b)=>a.gradeFrom-b.gradeFrom||a.heartFrom-b.heartFrom||a.mode.localeCompare(b.mode)||a.lower.localeCompare(b.lower));
 return {...baseline,schema:'R7B-fine-repeatability-v1',excluded:{nonRoad:baseline.excluded.nonRoad,declaredOnly:baseline.excluded.declaredOnly},candidates,strataObserved:strata.size,limits:'Pente moyenne par bloc de 50 m minimum, cellules de 0,5 point. FC complète dans une même cellule de 5 bpm pour chaque bloc. Comparaisons descriptives seulement : vent, parcours, fatigue, puissance, retard de réponse cardiaque et relief intra-bloc non contrôlés.'};
}
export async function inspectFineRepeatability(files,{active=()=>true}={}){
 check(Array.isArray(files)&&files.length>=1&&files.length<=POLICY.maxFiles&&files.every(b=>b instanceof Uint8Array&&b.length>=14&&b.length<=MAX_BYTES)&&files.reduce((s,b)=>s+b.length,0)<=POLICY.maxBatchBytes,'Lot FIT hors périmètre');
 const guard=()=>check(active(),'Interruption');guard();const reports=[];
 for(const raw of files.map(b=>b.slice())){guard();const preview=await inspectLocalFit(raw,{active}),cadences=await inspectFineCadences(raw,{active});guard();reports.push({preview,cadences});}
 return describeFine(reports);
}
