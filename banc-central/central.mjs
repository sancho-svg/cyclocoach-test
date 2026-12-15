async function validateBatch({run,read,active,expected,onStage=()=>{}}){
 const guard=()=>{if(!active())throw Error('Conditions modifiées')};guard();onStage('tests');const simulation=await run();guard();
 if(!Array.isArray(simulation?.checks)||simulation.total!==expected||simulation.checks.length!==expected||simulation.passed!==simulation.checks.filter(c=>c?.ok===true).length)throw Error('Rapport incohérent');
 if(simulation.passed!==expected)return {simulation,state:null};
 onStage('history');const state=await read();guard();
 if(state?.report?.verified!==true||state.report.journalReadVerified!==true||state.report.activeApplicationModified!==false||state.report.activePrescription!==false||state.report.privateValuesExported!==false)throw Error('Lecture non validée');
 return {simulation,state};
}
function mayStart(s){return s.ready===true&&s.online===false&&s.hidden===false&&s.running===false&&s.attempted===false}
function existingObservation(s){const r=s?.journal?.records?.find(x=>x.date===s.date);return r?{date:r.date,observedAt:r.observedAt,feel:{...r.feel}}:null}
async function runCentralTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const start={ready:true,online:false,hidden:false,running:false,attempted:false},state={report:{verified:true,journalReadVerified:true,activeApplicationModified:false,activePrescription:false,privateValuesExported:false}},sim={total:1,passed:1,checks:[{ok:true}]},input={run:async()=>sim,read:async()=>state,active:()=>true,expected:1};
 await check('Départ automatique hors connexion après audit',()=>mayStart(start));
 await check('Cache incomplet, réseau actif et arrière-plan bloqués',()=>[{ready:false},{online:true},{hidden:true}].every(x=>!mayStart({...start,...x})));
 await check('Double lancement bloqué',()=>[{running:true},{attempted:true}].every(x=>!mayStart({...start,...x})));
 await check('Tests puis lecture automatique',async()=>{let a=[];let r=await validateBatch({...input,onStage:x=>a.push(x),read:async()=>{a.push('read');return state}});return a.join(',')==='tests,history,read'&&r.state===state});
 await check('Échec de test interdit la lecture',async()=>{let called=false;const r=await validateBatch({...input,run:async()=>({total:1,passed:0,checks:[{ok:false}]}),read:async()=>{called=true;return state}});return !called&&r.state===null});
 await check('Rapport incohérent refusé',()=>reject(()=>validateBatch({...input,run:async()=>({total:1,passed:1,checks:[{ok:false}]})})));
 await check('Interruption entre tests et lecture',async()=>{let active=true,called=false;return await reject(()=>validateBatch({...input,active:()=>active,run:async()=>{active=false;return sim},read:async()=>{called=true;return state}}))&&!called});
 await check('Interruption pendant lecture',async()=>{let active=true;return reject(()=>validateBatch({...input,active:()=>active,read:async()=>{active=false;return state}}))});
 await check('Modification active ou export privé refusés',async()=>await reject(()=>validateBatch({...input,read:async()=>({report:{...state.report,activeApplicationModified:true}})}))&&await reject(()=>validateBatch({...input,read:async()=>({report:{...state.report,privateValuesExported:true}})})));
 await check('Observation du jour retrouvée sans modification',()=>{let s={date:'2026-12-15',journal:{records:[{date:'2026-12-15',observedAt:1,feel:{fatigue:'high'}}]}};let p=existingObservation(s);p.feel.fatigue='low';return s.journal.records[0].feel.fatigue==='high'});
 await check('Observation ancienne non préremplie',()=>existingObservation({date:'2026-12-15',journal:{records:[{date:'2026-12-14',feel:{fatigue:'low'}}]}})===null);
 await check('Aucune observation inventée',()=>existingObservation({date:'2026-12-15',journal:{records:[]}})===null);
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export {validateBatch,mayStart,existingObservation,runCentralTests};
