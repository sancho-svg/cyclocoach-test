import {controller} from './h6g3g6-core-sim5f1-integrated.mjs';
import {exampleContext} from './h6g3g6-core-sim5f1-gear.mjs';
import {context,NAV,journal} from './h6g3g6-core-sim5f1-context.mjs';
import {validRange} from './h6g3g6-core-sim5f1-range.mjs';
const fail=m=>{throw Error(m)};
const text=m=>m.type==='cadence'?(m.direction==='basse'?'Augmente ta fréquence de pédalage.':'Diminue ta fréquence de pédalage.'):m.type==='hydratation'?'Hydratation.':m.type==='braquet'?(m.direction==='basse'?'Rajoute une dent.':'Enlève une dent.'):m.text;
// Pure bounded replay; no state mutation outside the transaction. Simulated technical start, not audible delivery.
export function durableReplay(rows,plans){if(!Array.isArray(rows)||!Array.isArray(plans)||rows.length>1000||plans.length>1000)fail('Limite fictive');
 const c=controller();let lastAt=-1000,end=Infinity,observed=0,nextDrink=600,events=[],gaps=0,last=null;const ps=new Map();let pa=-1;
 for(const [i,p] of plans.entries()){const v=p.legacyPlan;if(p.mode!=='simulation'||p.seq!==i+1||v?.version!==p.seq||typeof v.id!=='string'||!Number.isSafeInteger(p.at)||p.at<pa||!Array.isArray(v.grid)||v.grid.length!==8||v.grid[0]!==null||!v.grid.slice(1).every(validRange))fail('Prescription durable invalide');ps.set(p.seq,p);pa=p.at;}
 for(const [i,r] of rows.entries()){const p=ps.get(r.planVersion),next=ps.get(r.planVersion+1);if(!p||r.mode!=='simulation'||r.seq!==i||!Number.isSafeInteger(r.at)||r.at%1000!==0||r.at<lastAt+1000||r.at<p.at||(next&&r.at>=next.at)||(!i&&r.at!==0)||!(r.grade===null||Number.isFinite(r.grade)&&Math.abs(r.grade)<=25)||!(r.cadence===null||Number.isFinite(r.cadence)&&r.cadence>=0&&r.cadence<=220)||!(r.heart===null||Number.isFinite(r.heart)&&r.heart>=1&&r.heart<=250))fail('Mesure durable invalide');
 const gap=r.at-lastAt>1000;if(gap){c.interrupt();end=Infinity;gaps++;}else observed++;
 const ctx=context(r.coachContext),t=r.at/1000+1;
 const f={t,slope:r.grade,cadence:r.cadence,gps:r.grade!==null,cadFresh:r.cadence!==null,motion:r.cadence>0?'pedalage':r.cadence===0?'roue libre':'inconnue',safe:true,heart:r.heart,heartFresh:r.heart!==null,speed:ctx?.speed??null,gearContext:ctx?.gear===true?{...exampleContext}:null,nav:ctx?.nav?NAV[ctx.nav]:null,externalHydration:true,drink:observed>=nextDrink};
 c.tick(f,p.legacyPlan.grid,`${p.legacyPlan.id}:${p.seq}`);if(c.active&&t>=end)c.finish(c.active);const m=c.take();if(m){if(c.start(m)){end=t+(m.type==='cadence'?5:3);events.push({at:r.at,version:p.seq,type:m.type,text:text(m)});if(m.type==='hydratation')nextDrink=observed+600;}else c.finish(m,false)}
 lastAt=r.at;last={rawBand:c.last.rawBand,band:c.last.band,range:c.last.range,held:c.last.hysteresisHeld};}
 return {samples:rows.length,journal:journal(events),observedSeconds:observed,gaps,last};
}
