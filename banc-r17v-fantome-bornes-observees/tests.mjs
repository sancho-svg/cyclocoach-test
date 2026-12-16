import {reviewObservedRoute,publicSummary} from './review.mjs';
import {roadFixture} from '../banc-r17m-fantome-gps-lacunes/fixture.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const q=(o={})=>reviewObservedRoute(readFIT(roadFixture({elapsed:300.537,grade:0,windows:[[0,300]],...o})));
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 test('trajet observé sans décalage inventé',()=>{const r=q();return r.status==='observed-section-candidate'&&r.trace.elapsedS===300&&!r.fullSessionReplayProven});
 test('départ GPS manquant trois secondes mais distance bornée',()=>{const r=q({edit:p=>p.i<3?{...p,missingGps:true}:p});return r.status==='observed-section-candidate'&&r.trace.startOffsetMs===3000&&r.trace.points.length===298});
 test('départ trop éloigné exclu',()=>q({edit:p=>p.i<4?{...p,missingGps:true}:p}).reason==='boundary-distance');
 test('début trop tardif exclu',()=>q({edit:p=>p.i<7?{...p,missingGps:true}:p}).reason==='boundary-time');
 test('lacune intérieure refusée',()=>q({edit:p=>p.i===150?{...p,missingGps:true}:p}).reason==='interior-coordinate-missing');
 test('interruption temporelle longue refusée',()=>q({edit:p=>p.i>=150&&p.i<=160?null:p}).reason==='long-gps-gap');
 test('pause chronométrée longue refusée par cette voie',()=>q({timer:210.537,windows:[[0,100],[190,300]]}).reason==='long-stop-or-timer-uncertainty');
 test('chronométrage sans preuve refusé',()=>q({events:false}).reason==='long-stop-or-timer-uncertainty');
 test('absence de témoin de mouvement prolongée refusée',()=>q({edit:p=>({...p,speed:0})}).reason==='long-stop-or-motion-uncertainty');
 test('courte interruption du témoin de mouvement reste descriptive',()=>{const r=q({edit:p=>p.i>=100&&p.i<=120?{...p,speed:0}:p});return r.status==='observed-section-candidate'&&!r.physicalAbsenceOfLongStopsProven});
 test('original non modifié et bornes à revoir explicitement',()=>{const r=q();return r.originalModified===false&&r.requiresExplicitObservedBoundaryReview&&!r.referenceApproved&&!r.activePrescription});
 test('résumé sans points, durées ou coordonnées',()=>{const r=publicSummary(q());return !Object.hasOwn(r,'trace')&&!Object.hasOwn(r,'diagnostics')&&!r.privateValuesExported});
 test('petite lacune préservée dans le tracé observé',()=>{const r=q({edit:p=>p.i===150?null:p});return r.status==='observed-section-candidate'&&r.trace.gaps.length===1&&r.trace.points.length===300});
 test('borne GPS antérieure de plus d’une seconde refusée',()=>q({edit:p=>p.i===0?{...p,t:p.t-2}:p}).reason==='boundary-time');
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
