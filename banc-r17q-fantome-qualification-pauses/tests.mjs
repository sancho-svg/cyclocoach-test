import {classifyPauseMagnitude} from './qualification.mjs';
import {roadFixture} from '../banc-r17m-fantome-gps-lacunes/fixture.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const q=(o={})=>classifyPauseMagnitude(readFIT(roadFixture({elapsed:300.537,grade:0,windows:[[0,300]],...o})));
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 test('zéro déclaré et événements compatibles',()=>q().category==='no-pause-observed');
 test('écart sub-seconde non transformé en absence de pause',()=>{const r=q({timer:300});return r.category==='subsecond-discrepancy'&&r.declaredBand==='subsecond'&&!r.referenceApproved});
 test('pause de cinq secondes déclarée, non corroborée',()=>q({timer:295.537,events:false}).category==='brief-declared-pause');
 test('pause de vingt secondes dépasse limite relative',()=>q({timer:280.537,events:false}).category==='significant-declared-pause');
 test('arrêt corroboré malgré faible durée',()=>q({timer:299.537,windows:[[0,100],[101,300]]}).category==='corroborated-pause');
 test('immobilité corroborée sans écart déclaré',()=>q({edit:p=>p.i>=100&&p.i<=112?{...p,i:100,d:600,speed:0}:p}).category==='corroborated-pause');
 test('absence événements demeure provisoire',()=>q({events:false}).category==='no-pause-provisional');
 test('horloge incohérente demeure inconnue',()=>q({windows:[[0,200]]}).category==='unknown');
 test('lacune GPS ne qualifie jamais le trajet',()=>!q({edit:p=>p.i>=100&&p.i<=110?{...p,missingGps:true}:p}).routeQualified);
 test('aucune prescription, aucune preuve physique absolue',()=>{const r=q();return !r.referenceApproved&&!r.activePrescription&&!r.physicalAbsenceProven});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
