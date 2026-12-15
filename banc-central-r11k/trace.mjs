// R11K: bounded failure codes; no raw exception message, FIT identity, or individual values in the export.
const STAGES=new Set(['idle','tests','group-read','memory-read','batch-verify','bibliography-read','calendar-render','memory-render','science-render','journal-render','duration-render','final-render','complete','other-action']);
const messages=new Map([
 ['Conditions modifiées','conditions-changed'],['Interruption','conditions-changed'],['Lecture interrompue','conditions-changed'],['Date changée','date-changed'],['Date changée : relire','date-changed'],['Lecture interrompue ou date changée','date-or-interruption'],
 ['Archive initiale absente','archive-absent'],['Archives R8F2 absentes','archive-absent'],['Base R8F2 absente','archive-absent'],['Collection absente, vide ou divergente','collection-unavailable'],['Historique changé','history-changed'],['Collection changée pendant la lecture','history-changed'],
 ['Source divergente','source-mismatch'],['Charge divergente','load-mismatch'],['Inventaire divergent','inventory-mismatch'],['Inventaire quotidien divergent','inventory-mismatch'],['Inventaire technique divergent','inventory-mismatch'],
 ['Séance future ou non terminée','session-date'],['Durée divergente','timer-mismatch'],['Chronomètre incohérent','timer-mismatch'],['Durée non conservée','timer-mismatch'],['Mesures divergentes','measurements-mismatch'],['Bornes divergentes','bounds-mismatch'],['Calendrier divergent','calendar-mismatch'],['Confirmation divergente','confirmation-mismatch'],['Journal invalide','ledger-invalid'],['Lecture refusée','database-read-refused'],['Ouverture refusée','database-open-refused'],['Base occupée','database-blocked'],['Bibliothèque occupée','database-blocked'],
 ['Lecture non validée','batch-read-not-verified'],['Rapport incohérent','batch-report-invalid'],['Contexte non vérifié','context-not-verified'],['Contexte invalide','context-invalid'],['Référence invalide','reference-invalid']
]);
const names=new Set(['Error','TypeError','RangeError','SyntaxError','AbortError','QuotaExceededError','InvalidStateError','NotFoundError','SecurityError','VersionError','UnknownError','DataError','TransactionInactiveError','OperationError','NotReadableError']);
const stage=x=>STAGES.has(x)?x:'other-action';
export function createTrace(){
 let current='idle',last=null,progress=null,failure=null;
 return {
  mark(x){current=stage(x);},
  done(x){last=stage(x);},
  progress(i,n){if(Number.isSafeInteger(i)&&Number.isSafeInteger(n)&&i>=0&&i<=n&&n<=20000)progress={read:i,total:n}},
  fail(e,interrupted=false){failure={stage:current,code:interrupted?'interrupted':messages.get(typeof e?.message==='string'?e.message:'')??'unclassified',errorType:names.has(e?.name)?e.name:'other'};},
  snapshot(){return {schema:'R11K-failure-trace-v1',stage:current,lastCompleted:last,progress:progress?{...progress}:null,failure:failure?{...failure}:null,rawExceptionExported:false,privateValuesExported:false}}
 };
}
export function runTraceTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch{checks.push({name,ok:false})}};
 check('R11K : trace initiale sans erreur',()=>{let t=createTrace().snapshot();return t.stage==='idle'&&t.failure===null&&t.progress===null});
 check('R11K : étape et dernière étape achevée distinguées',()=>{let t=createTrace();t.mark('tests');t.done('tests');t.mark('group-read');return t.snapshot().stage==='group-read'&&t.snapshot().lastCompleted==='tests'});
 check('R11K : erreur connue classée sans texte original',()=>{let t=createTrace();t.mark('group-read');t.fail(Error('Historique changé'));let s=t.snapshot();return s.failure.code==='history-changed'&&!JSON.stringify(s).includes('Historique changé')});
 check('R11K : message inconnu privé non exporté',()=>{let t=createTrace();t.fail(Error('secret-test-FIT'));let s=t.snapshot();return s.failure.code==='unclassified'&&!JSON.stringify(s).includes('secret-test-FIT')&&!s.rawExceptionExported});
 check('R11K : type connu seulement',()=>{let t=createTrace();t.fail(new TypeError('secret'));return t.snapshot().failure.errorType==='TypeError'});
 check('R11K : interruption distincte',()=>{let t=createTrace();t.fail(Error('Historique changé'),true);return t.snapshot().failure.code==='interrupted'});
 check('R11K : progression bornée sans identifiants',()=>{let t=createTrace();t.progress(156,156);t.progress(99999,99999);let s=t.snapshot();return s.progress.read===156&&s.progress.total===156&&!s.privateValuesExported});
 check('R11K : copie du diagnostic et étape arbitraire refusée',()=>{let t=createTrace();t.mark('private-fixture');t.progress(1,2);let s=t.snapshot();s.progress.read=5;return t.snapshot().stage==='other-action'&&t.snapshot().progress.read===1});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
