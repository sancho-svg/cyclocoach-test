import {inspectRegister,openRegister,writeDeclaration,REAL} from '../banc-r16b-stockage-rendezvous/store.mjs';
import {declareHistory,reviewRegister,publicSummary} from '../banc-r16a-registre-rendezvous/register.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const $=id=>document.getElementById(id),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let state=null,busy=false,diagnostic=null,ready=false,needsReload=false;
const offline=()=>!navigator.onLine&&!document.hidden;
const fresh=()=>!!state&&!needsReload;
function cmd(){
 const status=$('status').value;
 if(!status||!state)return null;
 return {explicit:$('explicit').checked,expectedRevision:state.register.revision,status,date:status==='declared-assessment'?$('date').value:null,method:status==='declared-assessment'?$('method').value:null};
}
function allowed(){
 const c=cmd();if(!c?.explicit)return false;
 try{return declareHistory(state.register,c,Date.now())!==state.register}catch{return false}
}
function refresh(){
 $('network').textContent=navigator.onLine?'Internet actif — couper avant lecture':'Hors connexion';
 $('read').disabled=!ready||busy||!offline();
 const enabled=fresh()&&offline()&&!busy;
 $('status').disabled=!enabled;
 $('fields').hidden=$('status').value!=='declared-assessment';
 $('date').disabled=!enabled||$('fields').hidden;$('method').disabled=$('date').disabled;
 $('date').max=localDay(Date.now());
 $('explicit').disabled=!enabled||!$('status').value;
 $('save').disabled=!enabled||!allowed();
 $('export').disabled=busy||!diagnostic;
}
function render(){
 const r=reviewRegister(state.register,Date.now()),text=r.declared?'Référence déclarée : '+r.declared.date+' — réévaluation indicative : '+r.declaredReviewDate+'.':r.historyStatus==='no-known-assessment'?'Aucune évaluation connue déclarée.':'Historique inconnu. Aucune échéance inventée.';
 $('current').textContent=(state.present?'Registre présent. ':'Registre absent, non créé. ')+text+' Aucune FTP vérifiée.';
 $('status').value='';$('date').value='';$('method').value='';$('explicit').checked=false;
}
function report(status,more={}){
 const r=state?reviewRegister(state.register,Date.now()):null;
 diagnostic={...(r?publicSummary(r):{}),schema:'R16F-P1-diagnostic-v1',status,storePresent:state?.present??null,revision:state?.register.revision??null,activePrescription:false,privateValuesExported:false,networkAtEnd:navigator.onLine,...more};
}
$('read').onclick=async()=>{
 if(!offline()||busy)return;
 busy=true;diagnostic=null;state=null;needsReload=true;refresh();$('phase').textContent='Lecture…';
 try{
  const x=await inspectRegister();if(!offline())throw Error('interrupted');
  state=x;needsReload=false;render();report('read-success',{confirmationWritten:false});
  $('phase').textContent='Lecture terminée. Aucun enregistrement modifié.';
 }catch{$('phase').textContent='Lecture non aboutie. Aucun résultat utilisé.';report('read-refused',{confirmationWritten:false})}
 finally{busy=false;refresh()}
};
$('save').onclick=async()=>{
 if(busy||!offline()||!fresh()||!allowed())return;
 const before=state,c=cmd();busy=true;diagnostic=null;refresh();let db;
 try{
  const actual=await inspectRegister();if(!offline()||!same(actual,before))throw Error('context-changed');
  // Validate again before any explicit initialization.
  declareHistory(actual.register,c,Date.now());
  db=await openRegister(REAL,{create:!actual.present,explicit:true});
  if(!db)throw Error('store-missing');
  const r=await writeDeclaration(db,c,{active:offline});
  if(r.postWriteVerified&&offline()){
   state={present:true,register:r.register};needsReload=false;render();report('write-verified',{confirmationWritten:true,postWriteVerified:true});
   $('phase').textContent='Déclaration enregistrée et relue. Aucun résultat FTP créé.';
  }else{
   needsReload=true;report('write-review-required',{confirmationWritten:r.committed,postWriteVerified:false});$('phase').textContent='Enregistrement à revérifier. Relis le registre avant toute autre action.';
  }
 }catch{needsReload=true;report('write-refused',{confirmationWritten:false,postWriteVerified:false});$('phase').textContent='Enregistrement non confirmé. Relis le registre.'}
 finally{db?.close();busy=false;$('explicit').checked=false;refresh()}
};
for(const id of ['status','date','method'])$(id).onchange=()=>{$('explicit').checked=false;refresh()};
$('explicit').onchange=refresh;
$('export').onclick=()=>{if(!diagnostic||busy)return;const u=URL.createObjectURL(new Blob([JSON.stringify(diagnostic,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-R16F-rendezvous.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
window.addEventListener('online',refresh);window.addEventListener('offline',refresh);document.addEventListener('visibilitychange',refresh);
ready=true;$('module').textContent='R16F-P1 prêt.';refresh();
