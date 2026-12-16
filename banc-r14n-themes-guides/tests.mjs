import {chooseGuidedTheme,themeCatalog} from './themes.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const month='2026-12',past=(m,id)=>({month:m,themeId:id}),completed=m=>({month:m,kind:'guided',state:'completed'});
 const preview=(history=[])=>({summary:{schema:'R14M-reservation-preview-v1',simulation:true,activePrescription:false,exerciseClearance:false,appointment:'guided',caution:'no-reported-alert'},ledger:{schema:'R14A-appointments-v1',months:[...history.map(h=>completed(h.month)),{month,kind:'guided',state:'planned',date:month+'-20'}]},rows:[{date:month+'-20',appointment:{kind:'guided',origin:'coach'}}]});
 const run=(o={})=>chooseGuidedTheme({mode:'simulation',preview:preview(o.history??[]),month,goal:'general',...o}),reject=f=>{try{f();return false}catch{return true}};
 test('douze thèmes distincts',()=>themeCatalog().length===12&&new Set(themeCatalog().map(t=>t.id)).size===12);
 test('choix coach et aucune prescription',()=>{const r=run();return r.origin==='coach'&&!!r.theme&&!r.activePrescription&&r.protocol===null&&!r.physiologicalNeedInferred});
 test('objectif cadence oriente le thème sans diagnostic',()=>run({goal:'cadence'}).theme.family==='coordination');
 test('objectif longue distance oriente le thème',()=>run({goal:'long-distance'}).theme.goals.includes('long-distance'));
 test('évite répétition de famille immédiatement précédente',()=>run({goal:'cadence',history:[past('2026-11','progressive-cadence')]}).theme.family!=='coordination');
 test('historique absent mais séance passée terminée : pas de choix arbitraire',()=>{const p=preview([past('2026-11','progressive-cadence')]);return run({preview:p}).reason==='theme-history-incomplete'});
 test('historique sans preuve d’achèvement refusé',()=>reject(()=>run({preview:preview(),history:[past('2026-11','progressive-cadence')]})));
 test('historique dupliqué refusé',()=>reject(()=>run({history:[past('2026-11','progressive-cadence'),past('2026-11','gear-management')]})));
 test('réservation provisoire ne choisit pas exercice',()=>{const p=preview();p.summary.appointment=null;p.rows[0].appointment=null;return run({preview:p}).theme===null});
 test('FTP prioritaire sur thème mensuel',()=>{const p=preview();p.summary.appointment='ftp-review';return run({preview:p}).reason==='ftp-priority'});
 test('signal de prudence bloque choix',()=>{const p=preview();p.summary.caution='review-before-intensity';return run({preview:p}).theme===null});
 test('répétition de référence justifiée après six mois',()=>{const h=[past('2026-06','progressive-cadence')],r=run({history:h,referenceReview:{source:'simulation-fixture',reviewMonth:month,reason:'comparability-review',themeId:h[0].themeId,previousMonth:h[0].month}});return r.reason==='repeat-reference-for-comparison'&&r.theme.id===h[0].themeId});
 test('répétition de référence trop proche non forcée',()=>{const h=[past('2026-11','progressive-cadence')],r=run({history:h,referenceReview:{source:'simulation-fixture',reviewMonth:month,reason:'comparability-review',themeId:h[0].themeId,previousMonth:h[0].month}});return r.reason!=='repeat-reference-for-comparison'});
 test('déterministe et sans modification des sources',()=>{const p=preview(),b=JSON.stringify(p),a=run({preview:p});return b===JSON.stringify(p)&&JSON.stringify(a)===JSON.stringify(run({preview:p}))&&!a.persisted});
 test('mode réel refusé',()=>reject(()=>run({mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
