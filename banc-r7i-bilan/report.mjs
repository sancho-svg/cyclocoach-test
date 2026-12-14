// Read-only presentation. Never rank independent cohorts or mix time models.
const slopes=['0 %','1–2 %','3–4 %','5–6 %','7–8 %','9–10 %','11 % et +'];
const bands=['1–59',...Array.from({length:12},(_,i)=>(60+5*i)+'–'+(64+5*i)),'120+'];
const check=(x,m)=>{if(!x)throw Error(m)};
const number=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
export function sportRows(groups){
 return groups.filter(g=>g.descriptiveAvailable===true).map(g=>{
  check(slopes.includes(g.slope)&&bands.includes(g.cadence)&&['strict','provisional-interior'].includes(g.mode)&&Number.isSafeInteger(g.qualifiedDays)&&g.qualifiedDays>=3&&Number.isSafeInteger(g.qualifiedSeconds)&&g.qualifiedSeconds>=60*g.qualifiedDays,'Groupe sportif invalide');
  check(number(g.speedKmh,0,108)&&number(g.heart,35,220),'Mesures manquantes');
  const flat=g.slope==='0 %';
  check(flat?(g.vam===null&&g.vamPerHeart===null):(number(g.vam,0,10800)&&number(g.vamPerHeart,0,309)),'VAM incohérente');
  check((g.gradeCell===null&&g.heartCell===null)||(number(g.gradeCell,-.5,30)&&Number.isInteger(g.gradeCell*2)&&number(g.heartCell,35,220)&&g.heartCell%5===0),'Cellule invalide');
  return {slope:g.slope,cadence:g.cadence,mode:g.mode,gradeCell:g.gradeCell,heartCell:g.heartCell,days:g.qualifiedDays,seconds:g.qualifiedSeconds,speedKmh:g.speedKmh,vam:g.vam,heart:g.heart,vamPerHeart:g.vamPerHeart};
 }).sort((a,b)=>slopes.indexOf(a.slope)-slopes.indexOf(b.slope)||bands.indexOf(a.cadence)-bands.indexOf(b.cadence)||a.mode.localeCompare(b.mode)||a.gradeCell-b.gradeCell||a.heartCell-b.heartCell);
}
function cohortCounts(x){return {groups:x.groups,observedOnThreeDates:x.observedOnThreeDates,displayable:x.displayable};}
function scenario(x){
 check(x.sport.coarse.length===x.independent.coarse.displayable&&x.sport.fine.length===x.independent.fine.displayable,'Nombre de groupes divergent');
 return {files:x.files,filesWithCoarseObservations:x.filesWithCoarseObservations,filesWithFineObservations:x.filesWithFineObservations,coarseCandidates:x.coarseCandidates,coarseDisplayable:x.coarseDisplayable,fineCandidates:x.fineCandidates,fineDisplayable:x.fineDisplayable,independent:{coarse:cohortCounts(x.independent.coarse),fine:cohortCounts(x.independent.fine)}};
}
export function diagnostic(r){
 check(r.schema==='R7I-local-report-v1'&&r.clockPromotionAuthorized===false&&r.learningEligible===false&&r.gridChangeAuthorized===false&&r.persisted===false,'Rapport incompatible');
 return {schema:r.schema,baseline:scenario(r.baseline),candidatesOnly:scenario(r.candidatesOnly),conditionalPool:scenario(r.conditionalPool),clockPromotionAuthorized:false,learningEligible:false,gridChangeAuthorized:false,persisted:false};
}
export function lines(r){
 diagnostic(r);const out=['BILAN LOCAL — observations, pas de classement','Médianes par date UTC : 3 dates qualifiées minimum, 60 s et 3 blocs par date. Les conditions de roulage ne sont pas appariées.'];
 for(const [key,title] of [['baseline','1. Référence R7F'],['candidatesOnly','2. Candidats seuls — EXPÉRIMENTAL'],['conditionalPool','3. Modèle commun — EXPÉRIMENTAL']]){
  const s=r[key];out.push('',title,s.filesWithCoarseObservations+'/'+s.files+' FIT avec observations');
  for(const kind of ['coarse','fine']){
   out.push(kind==='coarse'?'Pentes générales':'Cellules fines');
   const groups=s.sport[kind];
   for(const slope of slopes){
    const rows=groups.filter(g=>g.slope===slope);
    if(!rows.length){out.push(slope+' : données insuffisantes');continue;}
    for(const g of rows){
     const label=key==='baseline'?(g.mode==='strict'?'strict':'provisoire'):'conditionnel';
     out.push(slope+' | '+g.cadence+' tr/min | '+label+(kind==='fine'?' | pente '+g.gradeCell+' à moins de '+(g.gradeCell+.5)+' % | FC '+g.heartCell+' à moins de '+(g.heartCell+5)+' bpm':'')+' | '+g.days+' dates, '+g.seconds+' s','Vitesse '+g.speedKmh+' km/h | VAM '+(g.vam??'—')+' m/h | FC '+g.heart+' bpm | VAM/FC '+(g.vamPerHeart??'—'));
    }
   }
  }
  out.push('Comparaisons directes affichables : '+s.coarseDisplayable+' générales, '+s.fineDisplayable+' fines.');
 }
 out.push('','Aucune cadence optimale déterminée. Aucun changement de grille. Le diagnostic exporté ne contient pas ces valeurs sportives.');
 return out.join('\n');
}
