// Pure state machine and bounded, in-memory speech records. No device APIs.
export function actions(){const groups=new Map();let seq=0;return {begin(group,id){if(groups.has(group))return null;const token={group,id,n:++seq};groups.set(group,token);return token;},finish(token){if(!token||groups.get(token.group)!==token)return false;groups.delete(token.group);return true;},busy(group){return groups.has(group);}};}
export function journal(limit=30){let records=[],active=null;return {begin(variant,date){if(active)return null;active={variant,date,status:'en cours',events:[],utterances:[]};return active;},event(entry){if(active&&active.events.length<300)active.events.push(entry);},speech(entry){if(active&&active.utterances.length<100)active.utterances.push({...entry});},finish(status,durationMs){if(!active)return false;active.status=status;active.durationMs=durationMs;records.push(active);if(records.length>limit)records.shift();active=null;return true;},get count(){return records.length;},snapshot(){return structuredClone(records);}};}
export function duration(start,end){return Number.isFinite(start)&&Number.isFinite(end)&&end>=start?Math.round(end-start):null;}
export const diagnosticTexts={middle:'Minute. Attention, hydratation.',end:'Attention, fréquence de pédalage minimale 93 tours par minute.'};
export function feedbackTests(){const cases=[
 ['SIM2.2 — Double appui même commande refusé',()=>{let a=actions(),t=a.begin('g','a');return !!t&&a.begin('g','a')===null;}],
 ['SIM2.2 — Commandes concurrentes du groupe refusées',()=>{let a=actions();a.begin('g','a');return a.begin('g','b')===null;}],
 ['SIM2.2 — Groupes indépendants',()=>{let a=actions();return !!a.begin('g','a')&&!!a.begin('h','a');}],
 ['SIM2.2 — Relance après terminaison',()=>{let a=actions(),t=a.begin('g','a');return a.finish(t)&&!a.busy('g')&&!!a.begin('g','a');}],
 ['SIM2.2 — Ancienne fin ne déverrouille pas nouveau travail',()=>{let a=actions(),t=a.begin('g','a');a.finish(t);a.begin('g','b');return !a.finish(t)&&a.busy('g');}],
 ['SIM2.2 — Durée monotone',()=>duration(5,15.4)===10&&duration(15,5)===null&&duration(null,5)===null],
 ['SIM2.2 — Journal refuse un second essai actif',()=>{let j=journal();j.begin('a','d');return j.begin('b','d')===null;}],
 ['SIM2.2 — Journal conserve essais successifs',()=>{let j=journal();j.begin('a','d');j.event('début');j.speech({text:'93.',durationMs:1000});j.finish('terminé',1200);j.begin('b','d');j.finish('arrêt',400);let r=j.snapshot();return r.length===2&&r[0].events[0]==='début'&&r[0].utterances[0].durationMs===1000&&r[1].status==='arrêt';}],
 ['SIM2.2 — Journal export indépendant et copie isolée',()=>{let j=journal();j.begin('a','d');j.finish('terminé',1);j.snapshot()[0].status='altéré';return j.snapshot()[0].status==='terminé';}],
 ['SIM2.2 — Journal borné sans écrasement du dernier essai',()=>{let j=journal(2);for(let i=0;i<3;i++){j.begin(i,'d');j.finish('terminé',i);}return j.count===2&&j.snapshot()[0].variant===1&&j.snapshot()[1].variant===2;}],
 ['SIM2.2 — Diagnostic de position du mot minute',()=>diagnosticTexts.middle.startsWith('Minute.')&&diagnosticTexts.end.endsWith('minute.')],
 ['SIM2.2 — Aucun essai non terminé présenté comme terminé',()=>{let j=journal();j.begin('a','d');return j.count===0&&j.snapshot().length===0;}]
 ];return cases.map(([name,fn])=>{try{return {name,ok:!!fn()};}catch(e){return {name,ok:false,error:String(e)};}});}
