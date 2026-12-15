import {historyService} from '../banc-r9s-history/history.mjs';
import {rank,week,publicResult} from './decision.mjs';
export async function inspectStrategy(asOf,options={}){
 const active=options.active??(()=>true),r=await historyService.current(asOf,options);
 const base={asOf,date:asOf,environment:'indoor',weather:'unknown',goal:'cadence',available:true,previousPlanned:false,pain:false,fatigue:2};
 const scenarios=[rank(r,base),rank(r,{...base,fatigue:null,pain:null}),rank(r,{...base,pain:true}),rank(r,{...base,environment:'road',weather:'unsafe'}),rank(r,{...base,goal:'endurance'})];
 const expected=['cadence','recovery','rest','rest','endurance'];
 if(!active()||!scenarios.every((p,i)=>p.selected.id===expected[i]&&!p.activated&&!p.completePrescription))throw Error('Scénarios divergents');
 const w=week(r,{asOf,dates:[asOf],environment:'indoor',weather:'unknown',goal:'cadence',fatigue:2,pain:false});
 if(!active()||w.plans.length!==1||w.plans[0].selected.id!=='cadence')throw Error('Calendrier divergent');
 return {report:{schema:'R10A-strategy-review-v1',activities:r.summary.context.activities,scenarioResults:scenarios.map(publicResult),syntheticInputs:true,source:'R9S-current',scenarioCount:scenarios.length,weekSelectionVerified:true,verified:true,readOnly:true,activeApplicationModified:false,activationAuthorized:false},display:scenarios.map((p,i)=>'Scénario fictif '+(i+1)+' : '+p.selected.title+' — '+p.selected.minutes+' min indicatives. '+p.selected.reason).join('\n')+'\nAucun entraînement prescrit ni enregistré.'};
}
