// R10W : mémoire expérimentale de solutions ; aucune écriture ni prescription.
// Les observations sont injectées explicitement, jamais extraites implicitement du FIT.
import {explainPreview} from '../banc-central/science-r10v.mjs';
const definitions=Object.freeze([
 {id:'cadence-observe',family:'cadence',goal:'cadence',kind:'observation',label:'Comparer la cadence et le confort dans une même classe de pente.'},
 {id:'cadence-conditions',family:'cadence',goal:'cadence',kind:'observation',label:'Vérifier si les écarts de cadence surviennent dans des conditions comparables.'},
 {id:'endurance-observe',family:'endurance',goal:'endurance',kind:'observation',label:'Comparer le maintien de l’effort facile sur des parcours comparables.'},
 {id:'endurance-conditions',family:'endurance',goal:'endurance',kind:'observation',label:'Examiner les différences de terrain, de durée et de conditions avant de conclure.'},
 {id:'recovery-observe',family:'recovery',goal:'any',kind:'observation',label:'Réexaminer le ressenti et les données de charge avant toute progression.'},
 {id:'rest-observe',family:'rest',goal:'any',kind:'observation',label:'Réexaminer les conditions avant de reprendre une activité.'}
].map(Object.freeze));
const ck=(x,m)=>{if(!x)throw Error(m)};
const outcomes=['improved','unchanged','worse','inconclusive'];
const dateOK=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(Date.parse(s+'T00:00:00Z')).toISOString().slice(0,10)===s;
const contexts=['flat','grade-1-2','grade-3-4','grade-5-6','grade-7-8','grade-9-10','grade-11-plus','general'];
function contextOK(c){return c&&Object.keys(c).sort().join(',')==='environment,goal,terrain'&&['road','indoor'].includes(c.environment)&&['cadence','endurance','general'].includes(c.goal)&&contexts.includes(c.terrain)}
const applicable=(a,goal)=>a.goal==='any'||a.goal===goal||a.goal==='endurance'&&goal==='general';
const match=(a,b)=>a.environment===b.environment&&a.goal===b.goal&&a.terrain===b.terrain;
export function validateTrials(records,asOf){
 ck(dateOK(asOf)&&Array.isArray(records)&&records.length<=10000,'Historique expérimental invalide');
 const ids=new Set();
 for(const r of records){
  ck(r&&Object.keys(r).sort().join(',')==='action,context,date,id,outcome,quality'&&typeof r.id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(r.id)&&!ids.has(r.id),'Identifiant invalide ou dupliqué');ids.add(r.id);
  const a=definitions.find(a=>a.id===r.action);
  ck(a&&contextOK(r.context)&&applicable(a,r.context.goal)&&dateOK(r.date)&&r.date<asOf&&outcomes.includes(r.outcome)&&['comparable','uncertain'].includes(r.quality),'Observation non admissible');
  ck(r.quality==='comparable'||r.outcome==='inconclusive','Résultat non comparable présenté comme conclusion');
 }
 return true;
}
export function solutionPreview(preview,context,records,asOf){
 const science=explainPreview(preview);
 validateTrials(records,asOf);
 // The higher-level context decision always wins. No alternative can bypass it.
 if(!['cadence','endurance','recovery','rest'].includes(preview.candidate))return {status:'blocked-by-context',options:[],sourceIds:science.references.map(x=>x.id),activePrescription:false,persisted:false,causalEffectEstablished:false};
 ck(contextOK(context),'Contexte de comparaison absent ou invalide');
 if(['cadence','endurance'].includes(preview.candidate))ck(context.goal===preview.candidate||preview.candidate==='endurance'&&context.goal==='general','Objectif divergent');
 const available=definitions.filter(a=>a.family===preview.candidate&&applicable(a,context.goal));
 const options=available.map(a=>{
  const prior=records.filter(r=>r.action===a.id&&match(r.context,context));
  const usable=prior.filter(r=>r.quality==='comparable'&&r.outcome!=='inconclusive');
  const counts=Object.fromEntries(outcomes.map(k=>[k,prior.filter(r=>r.outcome===k).length]));
  const last=[...usable].sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id))[0]??null;
  // Descriptive signals, not effect-size estimates. A single adverse or unchanged
  // result is a review signal; never substitute a stronger exercise.
  const adverse=usable.some(r=>r.outcome==='worse'),noBenefit=usable.some(r=>r.outcome==='unchanged');
  const state=adverse?'review-adverse':noBenefit?'review-no-benefit':usable.length?'previously-observed':prior.length?'insufficient-comparability':'not-yet-observed';
  return {id:a.id,label:a.label,kind:a.kind,state,counts,comparableRecords:usable.length,lastComparableDate:last?.date??null};
 });
 // Keep all options visible; ordering is a workflow priority, not a medical efficacy ranking.
 const priority={'previously-observed':0,'not-yet-observed':1,'insufficient-comparability':2,'review-no-benefit':3,'review-adverse':4};
 options.sort((a,b)=>priority[a.state]-priority[b.state]||a.id.localeCompare(b.id));
 return {status:options.length?'observations-to-review':'no-compatible-observation',options,sourceIds:science.references.map(x=>x.id),activePrescription:false,persisted:false,causalEffectEstablished:false,efficacyRanking:false,durationMinutes:null,changeGrid:false};
}
export function runSolutionTests(){
 const p=candidate=>({candidate,activePrescription:false,provisional:true,minutes:null,fitnessEstimated:false,fatigueEstimated:false,recoveryEstimated:false});
 const date='2026-12-15',c={environment:'road',goal:'cadence',terrain:'grade-5-6'};
 const trial=(x={})=>({id:'trial1',action:'cadence-conditions',date:'2026-12-12',context:{...c},outcome:'unchanged',quality:'comparable',...x});
 const get=(r=[],ctx=c,pc=p('cadence'))=>solutionPreview(pc,ctx,r,date),checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 test('R10W : deux observations distinctes, aucune prescription',()=>{let x=get();return x.options.length===2&&!x.activePrescription&&!x.efficacyRanking});
 test('R10W : ne pas répéter en priorité une piste sans bénéfice',()=>{let x=get([trial()]);return x.options[0].id==='cadence-observe'&&x.options[1].state==='review-no-benefit'});
 test('R10W : résultat défavorable conservé comme réserve',()=>get([trial({outcome:'worse'})]).options[1].state==='review-adverse');
 test('R10W : succès observé ne prouve pas une causalité',()=>{let x=get([trial({outcome:'improved'})]);return x.options.some(a=>a.state==='previously-observed')&&!x.causalEffectEstablished});
 test('R10W : autre pente non transposée',()=>get([trial({context:{...c,terrain:'flat'}})]).options.every(a=>a.state==='not-yet-observed'));
 test('R10W : home trainer distinct de la route',()=>get([trial({context:{...c,environment:'indoor'}})]).options.every(a=>a.state==='not-yet-observed'));
 test('R10W : données incertaines non concluantes',()=>get([trial({quality:'uncertain',outcome:'inconclusive'})]).options.some(a=>a.state==='insufficient-comparability'));
 test('R10W : résultat incertain prétendument positif refusé',()=>reject(()=>get([trial({quality:'uncertain',outcome:'improved'})])));
 test('R10W : doublon refusé',()=>reject(()=>get([trial(),trial()])));
 test('R10W : date future ou courante refusée',()=>reject(()=>get([trial({date})]))&&reject(()=>get([trial({date:'2026-12-16'})])));
 test('R10W : calendrier invalide refusé',()=>reject(()=>get([trial({date:'2026-02-30'})])));
 test('R10W : action inconnue refusée',()=>reject(()=>get([trial({action:'fake'})])));
 test('R10W : priorité sécurité et contexte',()=>['stop','review','unavailable'].every(k=>get([],null,p(k)).options.length===0));
 test('R10W : repos et récupération ne proposent pas de travail plus intense',()=>['rest','recovery'].every(k=>get([],c,p(k)).options.every(x=>x.id.startsWith(k))));
 test('R10W : changement d’objectif incohérent refusé',()=>reject(()=>get([],c,p('endurance'))));
 test('R10W : aucune modification des observations ni grille',()=>{let r=[trial()],s=JSON.stringify(r),x=get(r);return s===JSON.stringify(r)&&!x.changeGrid&&!x.persisted&&x.durationMinutes===null});
 test('R10W : pistes endurance accessibles pour objectif général',()=>get([],{...c,goal:'general'},p('endurance')).options.length===2);
 test('R10W : résultat favorable comparable peut rester prioritaire sans prétendre être optimal',()=>{let x=get([trial({outcome:'improved'})]);return x.options[0].id==='cadence-conditions'&&!x.efficacyRanking});
 test('R10W : résultats contradictoires signalés avec prudence',()=>{let x=get([trial({outcome:'improved'}),trial({id:'trial2',outcome:'worse'})]);return x.options[1].state==='review-adverse'&&x.options[1].counts.improved===1});
 test('R10W : observation endurance pour objectif général relue',()=>{let ctx={...c,goal:'general'};return get([trial({action:'endurance-observe',context:ctx,outcome:'improved'})],ctx,p('endurance')).options[0].state==='previously-observed'});
 test('R10W : contexte non renseigné refusé',()=>reject(()=>get([],null)));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
