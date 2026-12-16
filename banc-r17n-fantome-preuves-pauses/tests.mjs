import {analyzePauseEvidence} from './evidence.mjs';
import {roadFixture} from '../banc-r17m-fantome-gps-lacunes/fixture.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const analyze=(o={})=>analyzePauseEvidence(readFIT(roadFixture({elapsed:300.537,grade:0,windows:[[0,300]],...o})));
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 test('durée fractionnaire, événements arrondis, aucune pause observée',()=>{const r=analyze();return r.status==='no-pause-observed'&&r.eventEvidence==='quantization-compatible'&&r.declaredPauseMs===0});
 test('une seconde de GPS initial manquante ne crée pas une pause',()=>analyze({edit:p=>p.i===0?{...p,missingGps:true}:p}).status==='no-pause-observed');
 test('durée déclarée positive prioritaire',()=>{const r=analyze({timer:280.537,windows:[[0,100],[120,300]]});return r.status==='pause-evidence'&&r.declaredPauseMs===20000&&r.eventPauseMs===20000});
 test('intervalle GPS recouvrant arrêt chronomètre',()=>{const r=analyze({timer:280.537,windows:[[0,100],[120,300]],edit:p=>p.i>100&&p.i<120?null:p});return r.gpsLongGaps===1&&r.gapsWithTimerStop===1&&r.status==='pause-evidence'});
 test('interruption GPS sans arrêt chronomètre non expliquée',()=>{const r=analyze({edit:p=>p.i>100&&p.i<120?null:p});return r.gpsLongGaps===1&&r.gapsUnexplained===1&&r.status==='unknown'});
 test('GPS manquant mais vitesse connue ne prouve pas trajet',()=>{const r=analyze({edit:p=>p.i>100&&p.i<120?{...p,missingGps:true}:p});return r.status==='no-pause-observed'&&r.gapsUnexplained===1&&!r.routeQualified});
 test('aucun événement : statut provisoire',()=>analyze({events:false}).status==='no-pause-provisional');
 test('événements incohérents : aucune preuve absence',()=>analyze({windows:[[0,200]]}).status==='unknown');
 test('immobilité malgré chronomètre actif',()=>analyze({edit:p=>p.i>=100&&p.i<=112?{...p,i:100,d:600,speed:0}:p}).status==='pause-evidence');
 test('vitesse manquante : prudence',()=>analyze({edit:p=>p.i===100?{...p,speed:null}:p}).status==='unknown');
 test('horodatage dupliqué : prudence',()=>analyze({edit:p=>p.i===100?{...p,t:p.t-1}:p}).status==='unknown');
 test('pas de qualification routière ou de séance',()=>{const r=analyze();return !r.routeQualified&&!r.physicalAbsenceProven&&!r.activePrescription});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
