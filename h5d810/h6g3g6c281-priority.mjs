import {junctionAlert} from './h6g3g6c28-junctions.mjs';
import {alerts,initialAlerts} from './h6g3g6c27-guide.mjs';
import {reserveHydration,acknowledgeHydration} from './h6g3g6c272-voice.mjs';
// At the approach to a candidate turn, keep the audio channel clear until 30 m past it.
export function priority(plan,q,seen,{enabled=true,busy=false,active=null}={}){
 const road=enabled?junctionAlert(plan,q,seen):null;
 const hold=q?.etat!=='arrivee'&&Number.isFinite(q?.km)&&(plan?.events??[]).some(e=>{const d=(e.km-q.km)*1000;return d>=-30.000001&&d<=150.000001;});
 const preempt=!!(road&&busy&&active!==road.id&&(!String(active??'').startsWith('intersection-')||road.id.endsWith('-imminente')));
 return {road:road&&(!busy||preempt)?road:null,preempt,hold,secondary:enabled&&!busy&&!road&&!hold};
}
export function priorityTests(){const details=[],check=(nom,ok)=>details.push({nom,ok:!!ok});const p={events:[{km:1,side:'droite',id:'intersection-0'}]},seen=new Set(),q=(km,minutesRoulees=10)=>({km,minutesRoulees,etat:'roule',phase:'Échauffement'}),opt={enabled:true};
 const a=priority(p,q(.88),seen,opt);check('120 m : route prioritaire',a.road?.text==='Dans 120 mètres, à droite.'&&!a.secondary);
 let s=alerts(initialAlerts(),q(.88),{}, {ready:a.secondary}).state;check('Hydratation due conservée à 120 m',s.pendingHydration&&s.hydration===1);seen.add(a.road.id);
 const wait=priority(p,q(.88),seen,opt);check('Après préannonce, silence secondaire',wait.hold&&!wait.secondary&&!wait.road);
 const b=priority(p,q(.985),seen,opt);check('15 m : tournez à droite avant hydratation',b.road?.text==='Tournez à droite.'&&!b.secondary);
 check('Interruption du rappel secondaire',priority(p,q(.985),seen,{busy:true,active:'hydratation'}).preempt);
 check('Interruption de la préannonce devenue urgente',priority(p,q(.985),new Set(),{busy:true,active:'intersection-0-approche'}).preempt);
 check('Pas de redémarrage de la même annonce en cours',!priority(p,q(.985),seen,{busy:true,active:'intersection-0-imminente'}).preempt&&!priority(p,q(.985),seen,{busy:true,active:'intersection-0-imminente'}).road);
 seen.add(b.road.id);check('Pas de rappel à 15 m après annonce',!priority(p,q(.985),seen,opt).secondary);check('Silence à 15 m après intersection',!priority(p,q(1.015),seen,opt).secondary);
 const after=priority(p,q(1.085),seen,opt);const n=alerts(s,q(1.085),{}, {ready:after.secondary});s=reserveHydration(n.state,n.event);check('Rappel différé après manœuvre',n.event?.id==='hydratation'&&s.pendingHydration);check('Interruption conserve rappel',acknowledgeHydration(s,1,false).pendingHydration);s=acknowledgeHydration(s,1,true);check('Rappel terminé non répété',!s.pendingHydration&&!alerts(s,q(1.085),{}, {ready:true}).event);
 check('Voix désactivée : aucune annonce',!priority(p,q(.985),new Set(),{enabled:false}).road&&!priority(p,q(.985),new Set(),{enabled:false}).secondary);
 check('Aucune manœuvre inventée',priority({events:[]},q(.985),seen,opt).secondary);
 check('Pas de manœuvre en pause, arrivée non bloquée',!priority(p,{...q(.985),etat:'pause'},new Set(),opt).road&&priority(p,{...q(1.025),etat:'arrivee'},seen,opt).secondary);
 check('Hydratation indépendante de la distance',alerts(initialAlerts(),q(.1,10),{}, {ready:true}).event?.id==='hydratation'&&!alerts(initialAlerts(),q(9,9),{}, {ready:true}).event);
 return details;
}
export async function tests(){const old=await (await import('./h6g3g6c28-tests.mjs')).tests(),details=[...old.details,...priorityTests()],reussis=details.filter(x=>x.ok).length;return {...old,version:'H6-G3G6.C2.8.1',tests:details.length,reussis,echecs:details.length-reussis,details};}
