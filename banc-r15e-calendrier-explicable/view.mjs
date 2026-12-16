// R15E — local, transparent calendar view. Preview, not a confirmed prescription.
import {previewSpecialAwareCalendar} from '../banc-r15d-repos-rendezvous/special.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)};
const reasons=Object.freeze({
 'recent-demanding-load':'La charge récente dépasse nettement ta référence de journées actives.',
 'accumulated-recent-load':'Plusieurs charges récentes se cumulent.',
 'activity-today-needs-review':'Une activité enregistrée aujourd’hui impose de réexaminer la suite.',
 'current-caution':'Les observations actuelles appellent à la prudence.',
 'load-history-incomplete':'La référence de charge ou les données récentes sont insuffisantes.',
 'context-incomplete':'Le contexte du jour est incomplet.',
 'actual-load-above-plan':'La charge réalisée dépasse le budget prévu.',
 'same-day-actual-above-budget':'La charge réalisée dépasse le budget conditionnel établi le jour même.',
 'same-day-load-overlap':'Les bornes de charge du jour chevauchent le budget : le dépassement reste incertain.',
 'same-day-evidence-unqualified':'La chronologie ou les données du jour ne permettent pas une comparaison fiable.' ,
 'actual-load-overlap':'Les bornes de charge ne permettent pas de conclure sur le dépassement.',
 'prior-load-unqualified':'La charge réalisée n’est pas suffisamment documentée.',
 'anticipated-cumulative-load':'Les charges prévues et récentes pourraient se cumuler.',
 'recovery-after-anticipated-demanding-session':'Une séance exigeante est envisagée avant cette journée.',
 'provisional-recovery-after-ftp':'Un rendez-vous semestriel est envisagé avant cette journée.',
 'special-session-load-needs-review':'Le contenu de la séance guidée précédente reste à préciser.'
});
const labels={
 'past':'Journée passée',
 'already-recorded':'Activité enregistrée',
 'unavailable':'Indisponible',
 'unknown':'Disponibilité non renseignée',
 'available-not-selected':'Disponible, non retenue',
 'candidate':'Créneau envisagé',
 'coach-rest':'Repos prévisionnel',
 'review-required':'À réexaminer'
};
const descriptions={
 'past':'Cette journée ne fait plus partie de la planification modifiable.',
 'already-recorded':'Une activité figure déjà dans l’historique du jour ; aucune autre séance n’est proposée ici.',
 'unavailable':'Aucune sortie proposée en raison de ton indisponibilité. Cela ne prouve pas une journée de repos.',
 'unknown':'Aucune disponibilité confirmée pour cette date.',
 'available-not-selected':'La disponibilité est une possibilité, pas une obligation de rouler.',
 'candidate':'Le coach envisage une séance, à préciser avant le départ.',
 'coach-rest':'Le coach réserve cette journée à la récupération dans son aperçu. Aucun repos réalisé n’est présumé.',
 'review-required':'Le coach ne retient pas de séance à ce stade ; les données doivent être réexaminées.'
};
export function calendarView(preview,today){
 const s=preview?.summary;
 ck(s?.schema==='R14M-reservation-preview-v1'&&s.simulation===true&&s.specialRecovery?.version==='R15D-v1'&&s.persisted===false&&s.activePrescription===false&&s.exerciseClearance===false&&Array.isArray(preview.rows)&&preview.rows.length<=14,'invalid-calendar-preview');
 ck(typeof today==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(today)&&Number.isFinite(Date.parse(today+'T00:00:00Z'))&&new Date(today+'T00:00:00Z').toISOString().slice(0,10)===today,'invalid-date');
 const rows=preview.rows.map((r,i)=>{
  ck(typeof r.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&Number.isFinite(Date.parse(r.date+'T00:00:00Z'))&&new Date(r.date+'T00:00:00Z').toISOString().slice(0,10)===r.date&&(!i||r.date>preview.rows[i-1].date)&&Object.hasOwn(labels,r.slot)&&Array.isArray(r.reasons??[]),'invalid-calendar-row');
  ck((r.slot==='past')===(r.date<today),'past-status-divergent');
  const special=r.appointment??r.reservation;
  ck(!(r.appointment&&r.reservation)&&(!special||r.slot==='candidate'&&special.origin==='coach'&&special.requiresDayReview===true&&['guided','guided-review','ftp-review'].includes(special.kind)),'invalid-special-slot');
  const why=(r.reasons??[]).map(k=>{ck(Object.hasOwn(reasons,k),'unknown-explanation');return reasons[k]});
  const label=special?.kind==='ftp-review'?'Réévaluation semestrielle à préparer':special?.kind==='guided'?'Séance guidée à préparer':special?.kind==='guided-review'?'Créneau guidé provisoire':labels[r.slot];
  const description=special?'Le coach réserve un créneau existant. Le contenu et l’intensité restent à définir après réexamen.':descriptions[r.slot];
  return {date:r.date,slot:r.slot,label,description,explanations:[...new Set(why)],availability:r.status,requiresReview:r.date>=today&&['candidate','coach-rest','review-required'].includes(r.slot),restCountsAsMissed:false,actualRestVerified:false,minutes:null,intensity:null,simulation:true};
 });
 const count=k=>rows.filter(r=>r.slot===k).length;
 ck(count('candidate')===s.plannedSlots&&count('coach-rest')===s.restDays&&count('review-required')===s.reviewDays,'calendar-count-divergent');
 return {schema:'R15E-calendar-view-v1',asOf:today,rows,counts:{opportunities:count('candidate'),provisionalRest:count('coach-rest'),review:count('review-required')},note:'Planning prévisionnel : la charge et la récupération seront réexaminées avant chaque départ.',simulation:true,activePrescription:false,exerciseClearance:false,persisted:false};
}
export function previewCalendarView(input){
 ck(input?.mode==='simulation','simulation-required');
 return calendarView(previewSpecialAwareCalendar(input),localDay(input.now));
}
export function publicSummary(v){
 return {schema:v.schema,simulation:true,displayedDays:v.rows.length,activePrescription:false,privateDatesExported:false,privateExplanationsExported:false};
}
