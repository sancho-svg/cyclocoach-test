import {controller,tests as controllerTests,timingTests} from './h6g3g6-core-sim5f1-integrated.mjs';
import {exampleContext} from './h6g3g6-core-sim5f1-gear.mjs';
import {context,NAV,journal} from './h6g3g6-core-sim5f1-context.mjs';
import * as C from './h6g3g6-core-sim5f1-session.mjs';
import * as S from './h6g3g6-core-sim5f1-store.mjs';
import * as B from './h6g3g6-core-sim5f1-bridge.mjs';
const fail=m=>{throw Error(m)};
const text=(m)=>m.type==='cadence'?(m.direction==='basse'?'Augmente ta fréquence de pédalage.':'Diminue ta fréquence de pédalage.'):m.type==='hydratation'?'Hydratation.':m.type==='braquet'?(m.direction==='basse'?'Rajoute une dent.':'Enlève une dent.'):m.text;
export const make=(cadence=90,grade=5,gear=true,nav=null,heart=136)=>({...B.frame(cadence,grade,heart),coachContext:{speed:18,gear,nav}});
// Only confirmed simulation rows. Technical durations are simulated (5 / 3 seconds).
// This first extended bank only accepts uninterrupted sequences. No inference of real speed or safety.
export function accumulator(){const c=controller();let count=0,end=Infinity,events=[],plans=new Map(),last=null;function addPlan(p){const v=C.checkedPlan(p.legacyPlan);if(v.version!==p.seq||plans.has(p.seq))fail('Version de prescription incohérente');plans.set(p.seq,{...v,at:p.at})}
 function push(r){const p=plans.get(r.planVersion);if(!p||r.seq!==count||r.at!==count*1000||r.at<p.at)fail('Séquence fictive continue requise');C.checkedFrames([r],1);const ctx=context(r.coachContext),t=r.at/1000+1;const f={t,slope:r.grade,cadence:r.cadence,gps:r.grade!==null,cadFresh:r.cadence!==null,motion:r.cadence>0?'pedalage':r.cadence===0?'roue libre':'inconnue',safe:true,heart:r.heart,heartFresh:r.heart!==null,speed:ctx?.speed??null,gearContext:ctx?.gear===true?{...exampleContext}:null,nav:ctx?.nav?NAV[ctx.nav]:null};c.tick(f,p.grid,`${p.id}:${p.version}`);if(c.active&&t>=end)c.finish(c.active);const m=c.take();let notice=null;if(m){if(c.start(m)){end=t+(m.type==='cadence'?5:3);notice={at:r.at,version:p.version,type:m.type,text:text(m)};events.push(notice)}else c.finish(m,false)}count++;last={rawBand:c.last.rawBand,band:c.last.band,range:c.last.range,held:c.last.hysteresisHeld};return notice?structuredClone(notice):null;}
 return {addPlan,push,summary:()=>structuredClone({samples:count,journal:events,last}),get count(){return count}};
}
export function replay(rows,plans){const a=accumulator();for(const p of plans)a.addPlan(p);for(const r of rows)a.push(r);return a.summary()}
export async function readArchive(db,id){if(!db.name.startsWith(S.DB+'.test.extended.'))fail('Base étendue fictive uniquement');const a=await S.getActivity(db,id),rev=(await S.state(db)).revision;if(!a||a.status!=='archived'||a.count>1000)fail('Archive étendue invalide');const rows=await S.rows(db,'samples',id,0,1000),plans=await S.rows(db,'plans',id,1,1000);if(rows.length!==a.count||plans.length!==a.planCount)fail('Archive incomplète');const result=replay(rows,plans),stored=journal(a.coachJournal);if(JSON.stringify(result.journal)!==JSON.stringify(stored)||(await S.state(db)).revision!==rev)fail('Journal non reproductible');return {...result,stored};}
export function units(){let out=[...controllerTests(),...timingTests()];const t=(name,f)=>{try{out.push({name,ok:!!f()})}catch(e){out.push({name,ok:false,error:e.message})}};const p=B.plan(),v=C.checkedPlan(p),stored={seq:1,at:0,legacyPlan:v},rows=(n,fn)=>Array.from({length:n},(_,i)=>({...fn(i),seq:i,at:i*1000,planVersion:1})),run=(n,fn)=>replay(rows(n,fn),[stored]),reject=f=>{try{f();return false}catch{return true}};
 t('Étendu : contexte copié et validé',()=>{let f=make(),a=C.checkedFrames([f],1);f.coachContext.gear=false;return a[0].coachContext.gear===true});
 t('Étendu : direction navigation non autorisée refusée',()=>reject(()=>C.checkedFrames([make(90,5,true,'other')],1)));
 t('Étendu : braquet absent si contexte absent',()=>!run(90,()=>B.frame(80)).journal.some(x=>x.type==='braquet'));
 t('Étendu : braquet absent si FC inconnue',()=>!run(90,()=>make(80,5,true,null,null)).journal.some(x=>x.type==='braquet'));
 t('Étendu : hausse cadence, dent, confirmation',()=>run(90,i=>make(i>=69?90:80)).journal.map(x=>x.text).join('|')==='Augmente ta fréquence de pédalage.|Rajoute une dent.|Fréquence de pédalage cible atteinte.');
 t('Étendu : baisse cadence, dent, confirmation',()=>run(90,i=>make(i>=69?94:105,0)).journal.map(x=>x.text).join('|')==='Diminue ta fréquence de pédalage.|Enlève une dent.|Fréquence de pédalage cible atteinte.');
 t('Étendu : navigation prioritaire à 600 s puis hydratation',()=>{const r=run(620,i=>make(90,5,true,i===599?'right':null));return r.journal.map(x=>x.text).join('|')==='Tourne à droite.|Hydratation.'&&r.journal[0].at===599000});
 t('Étendu : aucune hydratation prématurée',()=>!run(599,()=>make()).journal.some(x=>x.type==='hydratation'));
 t('Étendu : rupture refusée par ce banc continu',()=>{const r=rows(2,()=>make());r[1].at=4000;return reject(()=>replay(r,[stored]))});
 t('Étendu : journal hors schéma refusé',()=>reject(()=>journal([{at:0,type:'heart',version:1,text:'FC'}])));
 return out;}
