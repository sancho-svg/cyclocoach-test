// R16T — local presentation of descriptive cadence differences, never a ranking.
import {inspectLocalComparisons,publicSummary as counts} from '../banc-r16s-comparaisons-locales/comparisons.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)};
export const slopes=Object.freeze(['0 %','1–2 %','3–4 %','5–6 %','7–8 %','9–10 %','11 % et +']);
export const modes=Object.freeze({'strict':'Chronométrage strict','provisional-interior':'Chronométrage provisoire','conditional-candidate':'Chronométrage conditionnel — expérimental'});
const signed=(v,d=1)=>v===null?'—':(v>0?'+':'')+v.toLocaleString('fr-FR',{minimumFractionDigits:d,maximumFractionDigits:d});
const sensitivity={'positive-descriptive':'Écart positif stable au retrait d’une date','negative-descriptive':'Écart négatif stable au retrait d’une date','within-pilot-margin':'Dans la marge expérimentale','unstable-or-small':'Écart faible ou instable'};
export function comparisonView(r,{mode='strict',slope='5–6 %',resolution='coarse'}={}){
 ck(r?.schema==='R16S-descriptive-comparisons-v1'&&r.descriptiveOnly===true&&r.conditionsControlled===false&&r.gridChangeAuthorized===false&&r.optimalCadenceDetermined===false&&r.activePrescription===false&&r.standardizedReferencesQualified===false,'invalid-comparison');
 ck(Object.hasOwn(modes,mode)&&slopes.includes(slope)&&['coarse','fine'].includes(resolution),'invalid-filter');
 const group=r.cohorts[resolution][mode],rows=group.observations.filter(x=>x.slope===slope);
 const entries=rows.map(x=>({cadence:x.lower+' → '+x.higher+' tr/min',cell:resolution==='fine'?x.gradeCell.toLocaleString('fr-FR')+' à moins de '+(x.gradeCell+.5).toLocaleString('fr-FR')+' % ; FC '+x.heartCell+' à moins de '+(x.heartCell+5)+' bpm':null,days:x.days,
 speed:signed(x.speedDelta,2),vam:signed(x.vamDelta,0),heart:signed(x.heartDelta,1),ratio:signed(x.ratioDelta,2),
 speedSensitivity:sensitivity[x.speedSensitivity]??'Sensibilité non établie',vamSensitivity:slope==='0 %'?'Non applicable':sensitivity[x.vamSensitivity]??'Sensibilité non établie'}));
 return {schema:'R16T-comparison-view-v1',mode,modeLabel:modes[mode],slope,resolution,entries,empty:!entries.length,activities:r.activities??null,minimumDates:r.minimumDates,gridChangeAuthorized:false,optimalCadenceDetermined:false,activePrescription:false};
}
export async function inspectComparisons(options){return inspectLocalComparisons(options)}
export function diagnostic(r){return {...counts(r),schema:'R16T-comparaisons-diagnostic-v1',status:'read-success'}}
