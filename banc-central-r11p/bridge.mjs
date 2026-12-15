// R11M: non-prescriptive UI scenario + immutable diagnostic snapshot.
import {fromVerifiedState,publicScenario} from '../banc-r11l-dose/scenario.mjs';
export function scenarioView(s,input,now){
 try{
  const x=fromVerifiedState(s,input,now);
  return {lines:['Scénario de durée expérimental — ne pas suivre comme prescription.',x.reason,...(x.status==='scenario-only'?['Durée indicative : '+x.scenarioMinutes+' min.',...x.phases.map(p=>p.label+' : '+p.minutes+' min — '+p.effort)]:x.status==='no-ride'?['Aucun roulage proposé.']:['Aucune durée de roulage calculée.'])],report:publicScenario(x)};
 }catch{return {lines:['Scénario de durée indisponible ; décision de prudence inchangée.'],report:{durationScenarioEvaluated:false,durationScenarioAvailable:false,scenarioPhaseTotalsValid:false,individualDurationPrescribed:false,privateDurationValuesExported:false}}}
}
export function captureDiagnostic(data){
 if(!data||data.version!=='central-r11p-v1'||!data.simulation||!data.cache?.ok||typeof data.networkAtEnd!=='boolean'||typeof data.interrupted!=='boolean')return null;
 return JSON.parse(JSON.stringify(data));
}
export function exportDiagnostic(snapshot,online){
 if(!snapshot||typeof online!=='boolean')return null;
 return {...JSON.parse(JSON.stringify(snapshot)),exportedOnline:online,liveContextRevalidatedAtExport:false};
}
export function runBridgeMTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch{checks.push({name,ok:false})}};
 const data=()=>({version:'central-r11p-v1',cache:{ok:true},simulation:{passed:939},report:{activities:156},refusal:null,trace:{stage:'complete'},networkAtEnd:false,interrupted:false});
 check('R11M : dernier résultat indépendant du contexte mutable',()=>{let x=data(),s=captureDiagnostic(x);x.report.activities=0;return s.report.activities===156});
 check('R11M : export après reconnexion sans falsifier le réseau initial',()=>{let r=exportDiagnostic(captureDiagnostic(data()),true);return r.exportedOnline===true&&r.networkAtEnd===false&&!r.liveContextRevalidatedAtExport});
 check('R11M : refus initial et trace conservés',()=>{let x=data();x.report=null;x.refusal='refused';x.trace.stage='group-read';let y=exportDiagnostic(captureDiagnostic(x),true);return y.report===null&&y.refusal==='refused'&&y.trace.stage==='group-read'});
 check('R11M : contexte de durée invalide sans perte du coach ni valeur privée',()=>{let r=scenarioView(null,{},0);return !r.report.durationScenarioEvaluated&&!r.report.durationScenarioAvailable&&!r.report.individualDurationPrescribed&&!r.report.privateDurationValuesExported});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
