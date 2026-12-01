import * as M from './h6g3a-tracking.mjs';
import {emptyTracking,freeze} from './h6d2-tracking.mjs';
import {recommend} from './d57-coach.mjs';
import {dayKey} from './h6d2-planner.mjs';
export function run(){
 const date=new Date(2026,0,15,7),day=dayKey(date),at=m=>new Date(+date+m*60000),profile={rest:55,max:172,threshold:158};
 const mk=(minutes,type,fatigue=0)=>{const plan=recommend([],{now:date.toISOString(),minutes,profile,fatigue,mode:'adaptive'});return {date:day,state:'Prescription du jour',plan:{...plan,type}}};
 const original=mk(90,'cadence'),adapted=mk(75,'endurance'),rest=mk(90,'repos',9);
 const row={id:'a'.repeat(64),report:{date:at(60).toISOString(),activity:{type:'road'},summary:{seconds:4980,elapsed:5000,km:31.44,gain:358,hr:135,cadence:95},bands:[]}};
 const legacy=freeze(emptyTracking(),original,date),s0=M.migrate(legacy),key=s0.items[0].created;
 const native=M.create(M.empty(),original,[],date),v1=M.revise(native,key,adapted,[],at(10)),locked=M.confirmDeparture(v1,key,[],at(20),true),linked=M.associate(locked,key,row.id,[row],at(200));
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),assert=(x)=>{if(!x)throw Error('Assertion non satisfaite')},reject=fn=>{let refused=false;try{fn()}catch{refused=true}assert(refused)};
 const cases=[
 ['Migration sans modification de la source',()=>assert(eq(M.migrate(legacy).items[0].plan,legacy.items[0].plan)&&!('revisions' in legacy.items[0]))],
 ['Original conservé après adaptation',()=>assert(eq(native.items[0].plan,v1.items[0].plan)&&!native.items[0].revisions.length)],
 ['Adaptation distincte avec horodatage réel fourni',()=>assert(v1.items[0].revisions[0].created===at(10).toISOString()&&v1.items[0].revisions[0].plan.A.minutes===adapted.plan.A.minutes)],
 ['Adaptation identique refusée',()=>reject(()=>M.revise(v1,key,adapted,[],at(11)))],
 ['Adaptation antidatée refusée',()=>reject(()=>M.revise(v1,key,original,[],at(5)))],
 ['Adaptation après début connu refusée',()=>reject(()=>M.revise(v1,key,original,[row],at(61)))],
 ['Confirmation explicite obligatoire',()=>reject(()=>M.confirmDeparture(v1,key,[],at(20),false))],
 ['Départ après activité connue refusé',()=>reject(()=>M.confirmDeparture(v1,key,[row],at(61),true))],
 ['Départ figé sur dernière version',()=>assert(M.effective(locked.items[0]).plan.A.minutes===adapted.plan.A.minutes)],
 ['Adaptation après confirmation refusée',()=>reject(()=>M.revise(locked,key,original,[],at(30)))],
 ['Association sans confirmation refusée',()=>reject(()=>M.associate(s0,key,row.id,[row],at(200)))],
 ['Association réelle admissible dans scénario simulé',()=>assert(linked.items[0].rideId===row.id)],
 ['FIT antérieur à la confirmation refusé',()=>reject(()=>M.associate(locked,key,row.id,[{...row,report:{...row.report,date:at(15).toISOString()}}],at(200)))],
 ['FIT non terminé refusé',()=>reject(()=>M.associate(locked,key,row.id,[row],at(70)))],
 ['Évaluation utilise la version adaptée',()=>assert(Math.abs(M.assessment(linked.items[0],row,at(200)).ratio-83/adapted.plan.A.minutes)<1e-9)],
 ['Deuxième association refusée',()=>reject(()=>M.associate(linked,key,row.id,[row],at(200)))],
 ['Export / relecture conserve toutes les versions',()=>assert(eq(M.validate(JSON.parse(JSON.stringify(linked))),linked))],
 ['Repos adapté conservé sans autoriser un départ',()=>{const r=M.revise(v1,key,rest,[],at(15));assert(r.items[0].revisions.at(-1).plan.A.minutes===0);reject(()=>M.confirmDeparture(r,key,[],at(20),true))}],
 ['Note historique sans fausse prescription',()=>{const s=M.annotateLegacy(s0,key,'Adaptation rapportée après coup, non certifiée.',at(200));assert(s.items[0].annotation.recordedAt===at(200).toISOString()&&!M.effective(s.items[0])&&!s.items[0].revisions.length);reject(()=>M.associate(s,key,row.id,[row],at(200)))}],
 ['Annulation après départ refusée',()=>reject(()=>M.cancel(locked,key))],
 ['Version corrompue refusée',()=>{const s=structuredClone(locked);s.items[0].departure.revision=key;reject(()=>M.validate(s))}],
 ['Retrait du lien sans perte des versions',()=>{const s=M.unlink(linked,key);assert(!s.items[0].rideId&&eq(s.items[0].revisions,linked.items[0].revisions)&&eq(s.items[0].departure,linked.items[0].departure))}]
 ];
 const tests=cases.map(([nom,fn])=>{try{fn();return {nom,ok:true}}catch(e){return {nom,ok:false,erreur:e.message}}});return {version:'H6-G3A1',tests:tests.length,reussis:tests.filter(x=>x.ok).length,echecs:tests.filter(x=>!x.ok).length,details:tests,donnees:'synthétiques en mémoire',ecrituresBase:0,ecrituresSuivi:0};
}
