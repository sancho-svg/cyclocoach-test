import {buildGuidedProtocol,protocolSummary} from './protocol.mjs';
import {themeCatalog} from '../banc-r14n-themes-guides/themes.mjs';
export function fixture(themeId='effort-recovery',environment='indoor'){
 const month='2026-12',catalog=themeCatalog(),goal=catalog.find(t=>t.id===themeId).goals[0],other=catalog.filter(t=>t.id!==themeId);
 // Make requested theme an eligible six-month reference; real selection still runs.
 const h={month:'2026-06',themeId},selection={mode:'simulation',month,goal,history:[h],referenceReview:{source:'simulation-fixture',reviewMonth:month,reason:'comparability-review',themeId,previousMonth:h.month},preview:{summary:{schema:'R14M-reservation-preview-v1',simulation:true,activePrescription:false,exerciseClearance:false,appointment:'guided',caution:'no-reported-alert'},ledger:{schema:'R14A-appointments-v1',months:[{month:h.month,kind:'guided',state:'completed'},{month,kind:'guided',state:'planned',date:month+'-20'}]},rows:[{date:month+'-20',appointment:{kind:'guided',origin:'coach'}}]}};
 const cadence=['progressive-cadence','pedaling-fluidity','force-endurance','gear-management'].includes(themeId),metric=cadence?'cadence':'heart',repeat=!['easy-endurance','effort-economy','late-session-consistency','active-recovery'].includes(themeId);
 const hr={metric:'heart',range:[100,110]},work={metric,range:cadence?[85,90]:[120,130]};
 return {mode:'simulation',selection,sessionId:'demo-session',routeRevision:'demo-route',environment,routeQualification:{source:'simulation-fixture',routeRevision:'demo-route',asphaltVerified:true,safeExerciseWindowsVerified:true,climbVerified:true},profile:{source:'simulation-fixture',revision:'demo-profile',themeId,environment,routeRevision:'demo-route',budgetS:2400,warmupS:300,cooldownS:300,repeats:repeat?2:1,heartCeiling:[140,140],durations:{work:120,steady:300,progressive:120,recovery:120,easy:300},targets:{warmup:hr,cooldown:hr,recovery:hr,easy:hr,work,steady:work,progressive:work}}};
}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const run=(o={})=>buildGuidedProtocol({...fixture(),...o});
 test('12 thèmes construisent un protocole distinctement identifié',()=>themeCatalog().every(t=>buildGuidedProtocol(fixture(t.id)).themeId===t.id));
 test('échauffement et retour au calme obligatoires',()=>{const p=run();return p.phases[0].role==='warmup'&&p.phases.at(-1).role==='cooldown'});
 test('alternance effort récupération, répétitions bornées',()=>run().phases.map(x=>x.role).join(',')==='warmup,work,recovery,work,recovery,cooldown');
 test('horloge contiguë sans chevauchement',()=>{const p=run();return p.phases.every((x,i)=>x.endS-x.startS===x.seconds&&x.startS===(i?p.phases[i-1].endS:0))&&p.totalS===p.phases.at(-1).endS});
 test('récupération ne demande pas augmentation',()=>run().phases.filter(x=>['warmup','recovery','cooldown'].includes(x.role)).every(x=>!x.allowIncrease));
 test('plafond de durée dépassé refusé',()=>{const x=fixture();x.profile.budgetS=600;return reject(()=>buildGuidedProtocol(x))});
 test('plafond FC dépassé refusé',()=>{const x=fixture();x.profile.targets.work.range=[135,150];return reject(()=>buildGuidedProtocol(x))});
 test('cible récupération contradictoire refusée',()=>{const x=fixture();x.profile.targets.recovery={metric:'heart',range:[125,135]};return reject(()=>buildGuidedProtocol(x))});
 test('cible cadence conserve plafond FC séparé',()=>{const p=buildGuidedProtocol(fixture('progressive-cadence'));return p.phases.some(x=>x.metric==='cadence'&&x.heartCeiling===140)});
 test('profil différent du thème refusé',()=>{const x=fixture();x.profile.themeId='easy-endurance';return reject(()=>buildGuidedProtocol(x))});
 test('profil non lié au parcours refusé',()=>{const x=fixture();x.routeRevision='other';return reject(()=>buildGuidedProtocol(x))});
 test('route non vérifiée refusée',()=>{const x=fixture('effort-recovery','road');x.routeQualification.asphaltVerified=false;return reject(()=>buildGuidedProtocol(x))});
 test('montée non vérifiée refusée',()=>{const x=fixture('climbing-endurance','road');x.routeQualification.climbVerified=false;return reject(()=>buildGuidedProtocol(x))});
 test('réservation ou signal défavorable ne construit pas exercice',()=>{const x=fixture();x.selection.preview.summary.caution='review-before-intensity';return reject(()=>buildGuidedProtocol(x))});
 test('durées et cibles non inventées, données intactes',()=>{const x=fixture(),b=JSON.stringify(x),p=buildGuidedProtocol(x);return b===JSON.stringify(x)&&p.phases[0].seconds===x.profile.warmupS&&!p.activePrescription&&!p.actualAudioEnabled});
 test('diagnostic sans valeurs cibles ni identifiant privé',()=>{const s=JSON.stringify(protocolSummary(run()));return !s.includes('heartCeiling')&&!s.includes('range')&&!s.includes('demo-session')});
 test('mode réel refusé',()=>reject(()=>run({mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
