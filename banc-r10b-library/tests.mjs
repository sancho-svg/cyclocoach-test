import {runTests as prior,fixture} from '../banc-r10a-strategy/tests.mjs';
import {CATALOG,cards,volume,publicResult} from './library.mjs';
export function runNewTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=f=>{try{f();return false}catch{return true}};
 const r=fixture(),base={asOf:'2026-12-15',date:'2026-12-15',environment:'road',weather:'safe',goal:'cadence',available:true,previousPlanned:false,pain:false,fatigue:2},v={schema:'R10B-fictional-volume-v1',speed:[18,24],gainPerHour:[100,300]},c=(x={},s=v)=>cards(r,{...base,...x},s);
 check('Catalogue versionné de 18 familles distinctes',()=>CATALOG.length===18&&new Set(CATALOG.map(x=>x.id)).size===18&&Object.isFrozen(CATALOG));
 check('Chaque famille a objectifs, critère et correspondance visuelle',()=>CATALOG.every(x=>x.title&&x.main&&x.secondary&&x.criterion&&x.visualKey&&x.visualBrief&&x.visualStatus==='pending'));
 check('Quatre familles seulement admissibles au stade R10A',()=>CATALOG.filter(x=>x.selectable).map(x=>x.id).join(',')==='rest,recovery,endurance,cadence');
 check('Cadence : durée, distance et D+ simultanés',()=>{const x=c().recommended;return x.id==='cadence'&&x.minutes===45&&x.volume.km.join(',')==='13,18'&&x.volume.gain.join(',')==='75,225'&&x.volume.status==='synthetic-example'});
 check('Endurance : durée choisie par le coach et phases exactes',()=>{const x=c({goal:'endurance'}).recommended;return x.id==='endurance'&&x.minutes===60&&x.phases.reduce((s,p)=>s+p.minutes,0)===60});
 check('Alternatives distinctes et phases complètes',()=>{const x=c();return x.alternatives.length===2&&new Set([x.recommended,...x.alternatives].map(y=>y.id)).size===3&&publicResult(x).phaseTotalsValid});
 check('Données personnelles non inventées en absence de référence',()=>{const x=c({},null).recommended;return x.volume.status==='pending'&&x.volume.km===null&&x.volume.gain===null});
 check('Intérieur : aucune distance ou pente inventée',()=>{const x=c({environment:'indoor'}).recommended;return x.volume.status==='not-applicable'&&x.volume.km===null&&x.volume.gain===null});
 check('Repos : aucune phase ni distance',()=>{const x=c({pain:true}).recommended;return x.id==='rest'&&x.minutes===0&&x.phases.length===0&&x.volume.km===null});
 check('Fatigue élevée et météo dangereuse : pas de famille ajoutée',()=>c({fatigue:9}).recommended.id==='rest'&&c({weather:'unsafe'}).recommended.id==='rest');
 check('Ressenti inconnu : roulage souple uniquement ou repos',()=>{const x=c({fatigue:null,pain:null});return x.recommended.id==='recovery'&&x.alternatives.every(a=>a.id==='rest')});
 check('Fourchette inversée ou valeur non finie refusée',()=>reject(()=>volume('road',45,{...v,speed:[24,18]}))&&reject(()=>volume('road',45,{...v,gainPerHour:[0,Infinity]})));
 check('Source de volume non qualifiée refusée',()=>reject(()=>volume('road',45,{...v,schema:'personal'})));
 check('Aucune modification de grille ou activation',()=>{const x=c();return !x.activated&&!x.persisted&&!x.completePrescription&&[x.recommended,...x.alternatives].every(y=>!y.cadenceGridChanged&&!y.activated)});
 check('Diagnostic sans empreinte ni valeurs sportives privées',()=>{const x=JSON.stringify(publicResult(c()));return !x.includes(r.context.source[0])&&!x.includes(base.date)&&!x.includes('gainPerHour')});
 check('Historique inchangé après les fiches',()=>{const before=JSON.stringify(r);c();return JSON.stringify(r)===before});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
