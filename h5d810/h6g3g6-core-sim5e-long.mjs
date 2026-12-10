import {controller} from './h6g3g6-core-sim5e-integrated.mjs';
import {exampleContext} from './h6g3g6-core-sim5e-gear.mjs';
import {context,NAV,journal} from './h6g3g6-core-sim5e-context.mjs';
import {validRange} from './h6g3g6-core-sim5e-range.mjs';
export const MAX_SAMPLES=86400;
const fail=m=>{throw Error(m)};
const text=m=>m.type==='cadence'?(m.direction==='basse'?'Augmente ta fréquence de pédalage.':'Diminue ta fréquence de pédalage.'):m.type==='hydratation'?'Hydratation.':m.type==='braquet'?(m.direction==='basse'?'Rajoute une dent.':'Enlève une dent.'):m.text;
export function accumulator(saved=null){
 const z=saved===null?{schema:1,count:0,lastAt:-1000,end:Infinity,observedSeconds:0,nextDrink:600,gaps:0,last:null,version:0,planAt:-1,engine:null}:structuredClone(saved);
 if(z.schema!==1||!Number.isSafeInteger(z.count)||z.count<0||z.count>MAX_SAMPLES||!Number.isSafeInteger(z.observedSeconds)||!Number.isSafeInteger(z.gaps)||z.observedSeconds+z.gaps!==z.count||!Number.isSafeInteger(z.lastAt)||!Number.isSafeInteger(z.nextDrink)||!Number.isSafeInteger(z.version)||(z.count===0)!==(z.engine===null))fail('Point incrémental invalide');
 const c=controller(()=>{},null,z.engine);let events=[];
 return {push(r,p){const v=p?.legacyPlan;if(p?.mode!=='simulation'||!Number.isSafeInteger(p.seq)||p.seq<1||v?.version!==p.seq||typeof v.id!=='string'||!Number.isSafeInteger(p.at)||p.at<z.planAt||!Array.isArray(v.grid)||v.grid.length!==8||v.grid[0]!==null||!v.grid.slice(1).every(validRange)||p.seq<z.version||p.seq>z.version+1)fail('Prescription incrémentale invalide');
 if(z.count>=MAX_SAMPLES||r.mode!=='simulation'||r.seq!==z.count||r.planVersion!==p.seq||!Number.isSafeInteger(r.at)||r.at%1000!==0||r.at<z.lastAt+1000||r.at<p.at||(!z.count&&r.at!==0)||!(r.grade===null||Number.isFinite(r.grade)&&Math.abs(r.grade)<=25)||!(r.cadence===null||Number.isFinite(r.cadence)&&r.cadence>=0&&r.cadence<=220)||!(r.heart===null||Number.isFinite(r.heart)&&r.heart>=1&&r.heart<=250))fail('Mesure incrémentale invalide');
 const ctx=context(r.coachContext),t=r.at/1000+1;
 if(r.at-z.lastAt>1000){c.interrupt();z.end=Infinity;z.gaps++;}else z.observedSeconds++;
 const f={t,slope:r.grade,cadence:r.cadence,gps:r.grade!==null,cadFresh:r.cadence!==null,motion:r.cadence>0?'pedalage':r.cadence===0?'roue libre':'inconnue',safe:true,heart:r.heart,heartFresh:r.heart!==null,speed:ctx?.speed??null,gearContext:ctx?.gear===true?{...exampleContext}:null,nav:ctx?.nav?NAV[ctx.nav]:null,externalHydration:true,drink:z.observedSeconds>=z.nextDrink};
 c.tick(f,v.grid,`${v.id}:${p.seq}`);if(c.active&&t>=z.end)c.finish(c.active);const m=c.take();if(m){if(c.start(m)){z.end=t+(m.type==='cadence'?5:3);events.push({at:r.at,version:p.seq,type:m.type,text:text(m)});if(m.type==='hydratation')z.nextDrink=z.observedSeconds+600;}else c.finish(m,false)}
 z.lastAt=r.at;z.count++;z.version=p.seq;z.planAt=p.at;z.last={rawBand:c.last.rawBand,band:c.last.band,range:c.last.range,held:c.last.hysteresisHeld};},
 snapshot(){return structuredClone({...z,engine:z.count?c.snapshot():null})},drain(){const out=journal(events);events=[];return out},summary(){return structuredClone({samples:z.count,observedSeconds:z.observedSeconds,gaps:z.gaps,last:z.last})}};
}
// Independent paginated replay from committed rows. No stored checkpoint used.
export async function replayDB(S,db,id,{signal,progress=()=>{}}={}){if(!db.name.startsWith(S.DB+'.test.long.'))fail('Base longue fictive uniquement');const rev=(await S.state(db)).revision,a=await S.getActivity(db,id);if(!a)fail('Activité absente');const r=accumulator(),ps=new Map();for(let start=1;;){const page=await S.rows(db,'plans',id,start,500);if(!page.length)break;for(const p of page){if(p.seq!==start++)fail('Prescription manquante');ps.set(p.seq,p)}}let events=[],n=0;for(;;){if(signal?.aborted)fail('Annulé');const page=await S.rows(db,'samples',id,n,500);if(!page.length)break;for(const row of page){const next=ps.get(row.planVersion+1);if(next&&row.at>=next.at)fail('Version de prescription incohérente');r.push(row,ps.get(row.planVersion));n++}events.push(...r.drain());await progress(n)}if((await S.state(db)).revision!==rev||n!==a.count||ps.size!==a.planCount||JSON.stringify(events)!==JSON.stringify(a.coachJournal))fail('Journal incrémental non reproductible');return {...r.summary(),journal:events,phase:a.phase};}
