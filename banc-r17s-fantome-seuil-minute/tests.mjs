import {classifyStop,reviewStops,previewPausePlan} from './stops.mjs';
const stop=(duration,extra={})=>({source:'simulation-fixture',lowerMs:duration,upperMs:duration,...extra});
const site={source:'simulation-fixture',safeZoneReviewed:true,stopLocationVerified:true,trafficExcluded:true,id:'demo',alongM:1000};
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 test('59 secondes : arrêt ordinaire',()=>classifyStop(stop(59000)).category==='ordinary-stop');
 test('60 secondes : arrêt ordinaire',()=>classifyStop(stop(60000)).category==='ordinary-stop');
 test('61 secondes : pause présumée',()=>classifyStop(stop(61000)).category==='presumed-pause');
 test('seuil traversé par incertitude : non qualifié',()=>classifyStop(stop(59000,{upperMs:61000})).category==='threshold-uncertain');
 test('feu rouge de deux minutes : jamais pause',()=>classifyStop(stop(120000,{cause:'traffic',causeVerified:true})).category==='traffic-stop');
 test('cause routière non prouvée ne devient pas preuve',()=>classifyStop(stop(120000,{cause:'traffic'})).category==='presumed-pause');
 test('dix arrêts de 20 s : aucune pause longue',()=>{const episodes=Array.from({length:10},(_,i)=>stop(20000,{startMs:i*40000,endMs:i*40000+20000}));const r=reviewStops({mode:'simulation',episodes,coverageComplete:true,totalDeclaredPauseMs:200000});return r.preference==='prefer-no-long-pause'&&r.counts['ordinary-stop']===10});
 test('cumul seul ne prouve ni présence ni absence de pause longue',()=>reviewStops({mode:'simulation',episodes:[],coverageComplete:false,totalDeclaredPauseMs:200000}).preference==='unknown');
 test('incohérence de cumul non ignorée',()=>reviewStops({mode:'simulation',episodes:[stop(20000,{startMs:0,endMs:20000})],coverageComplete:true,totalDeclaredPauseMs:80000}).preference==='unknown');
 test('intervalles superposés refusés',()=>reject(()=>reviewStops({mode:'simulation',episodes:[stop(20000,{startMs:0,endMs:20000}),stop(20000,{startMs:10000,endMs:30000})]})));
 test('pause longue sûre : plan fictif',()=>{const r=previewPausePlan({mode:'simulation',episode:stop(90000),site,durationQualified:true});return r.status==='fixture-plan'&&r.plan.durationMs===90000&&!r.activePrescription&&r.plan.historicalStopCause==='presumed-long-pause'});
 test('site non qualifié ou trafic non exclu : aucun plan',()=>[{}, {...site,trafficExcluded:false}].every(s=>!previewPausePlan({mode:'simulation',episode:stop(90000),site:s,durationQualified:true}).plan));
 test('arrêt routier long et arrêt ordinaire exclus du guidage',()=>[stop(120000,{cause:'traffic',causeVerified:true}),stop(60000)].every(episode=>!previewPausePlan({mode:'simulation',episode,site,durationQualified:true}).plan));
 test('durée incertaine ou non qualifiée : pas de décompte inventé',()=>!previewPausePlan({mode:'simulation',episode:stop(89000,{upperMs:91000}),site,durationQualified:true}).plan&&!previewPausePlan({mode:'simulation',episode:stop(90000),site}).plan);
 test('aucune autorisation réelle',()=>!classifyStop(stop(90000)).automaticStopAuthorized&&reject(()=>reviewStops({mode:'live',episodes:[]})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
