import {inspectSensitivity} from '../banc-r7c-sensibilite/sensitivity.mjs';
import {POLICY} from '../banc-r7-cadences/repeatability.mjs';
import {MAX_BYTES} from '../banc-r5-fit/fit-preview.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
export async function inspectSelection(files,{active=()=>true,analyze=inspectSensitivity}={}){
 const selected=Array.from(files??[]);
 check(selected.length>=1&&selected.length<=POLICY.maxFiles,'Sélectionner de 1 à 12 FIT');
 check(selected.every(f=>Number.isSafeInteger(f?.size)&&f.size>=14&&f.size<=MAX_BYTES&&typeof f.arrayBuffer==='function')&&selected.reduce((s,f)=>s+f.size,0)<=POLICY.maxBatchBytes,'Limite : 8 Mio par FIT et 32 Mio au total');
 const guard=()=>check(active(),'Analyse interrompue');guard();const data=[];
 for(const f of selected){guard();const b=await f.arrayBuffer();guard();check(b instanceof ArrayBuffer&&b.byteLength===f.size,'Taille du fichier modifiée');data.push(new Uint8Array(b));}
 const r=await analyze(data,{active});guard();
 check(r?.schema==='R7C-sensitivity-v1'&&r.files===selected.length&&Array.isArray(r.candidates)&&r.optimalCadence===null&&r.gridChangeAuthorized===false&&r.learningEligible===false&&r.persisted===false,'Résultat incompatible');
 return r;
}
export function diagnostic(r){
 check(r?.schema==='R7C-sensitivity-v1'&&r.learningEligible===false&&r.gridChangeAuthorized===false&&r.persisted===false&&r.optimalCadence===null,'Résultat incompatible');
 return {files:r.files,excluded:{nonRoad:r.excluded.nonRoad,declaredOnly:r.excluded.declaredOnly},strataObserved:r.strataObserved,comparisons:r.candidates.length,displayable:r.candidates.filter(x=>x.sufficientForDescriptiveDisplay).length,sensitivityAvailable:r.candidates.filter(x=>x.sensitivityEligible).length,learningEligible:false,gridChangeAuthorized:false,persisted:false};
}
export function lines(r){
 const d=diagnostic(r),out=[d.files+' FIT analysés ; '+d.excluded.nonRoad+' hors route ; '+d.excluded.declaredOnly+' sans chronomètre exploitable.',d.strataObserved+' cellules observées ; '+d.comparisons+' comparaisons ; '+d.displayable+' affichables ; '+d.sensitivityAvailable+' avec analyse de sensibilité.'];
 const fmt=(x,unit)=>x===null?'non disponible':(x.median>0?'+':'')+x.median+' '+unit;
 const labels={'positive-descriptive':'positif descriptif','negative-descriptive':'négatif descriptif','within-pilot-margin':'dans la marge pilote','unstable-or-small':'instable ou faible','insufficient':'insuffisant'};
 for(const c of r.candidates){out.push('',c.slope+' | pente '+c.gradeFrom+' à moins de '+c.gradeToExclusive+' % | FC '+c.heartFrom+' à moins de '+c.heartToExclusive+' bpm',c.lower+' → '+c.higher+' tr/min | '+c.distinctUtcDays+' dates UTC | '+c.mode);
 if(!c.sufficientForDescriptiveDisplay){out.push('Observations insuffisantes (3 dates requises).');continue;}
 out.push('Différence de vitesse : '+fmt(c.speedDeltaKmh,'km/h'),'Différence de VAM : '+fmt(c.vamDelta,'m/h'));
 if(c.sensitivityEligible){for(const [name,m] of [['Vitesse',c.speedSensitivity],['VAM',c.vamSensitivity]])if(m)out.push(name+' : '+(labels[m.status]??'non qualifié')+(m.leaveOneDayRange?' ; retrait par date : '+m.leaveOneDayRange.join(' à '):''));}else out.push('Sensibilité non disponible (4 dates contributrices requises).');
 }
 out.push('',r.limits,'Aucune cadence optimale déterminée. Grille inchangée.');return out.join('\n');
}
