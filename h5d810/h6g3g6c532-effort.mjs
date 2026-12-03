import {voiceEngine} from './h6g3g6c451-voice.mjs';
// C532: simulation-only arbiter. The caller must never supply live measurements.
const ROAD={left:'Tournez à gauche.',right:'Tournez à droite.',off:'Hors parcours. Recalcul en cours.',return:'Itinéraire recalculé.',join:'Parcours retrouvé.',round:'Rond-point, deuxième sortie.'};
export const MESSAGES={reduce:'Réduis ton effort.',reduceGear:'Rajoute une dent, réduis ton effort.',increase:'Tu peux augmenter légèrement ton effort.',easier:'Rajoute une dent.',harder:'Enlève une dent.',ceiling:'Maîtrise ton effort.',maintain:'Maintiens ce rythme.',warmup:'Échauffement, roule tranquillement.',work:'Début du travail.',recovery:'Récupération, relâche ton effort.',cooldown:'Retour au calme.',end:'Entraînement terminé.',climb:'Forte pente, anticipe ton braquet.',food:'Pense à t’alimenter.'};
export class AdaptivePilot {
 constructor({transport,event=()=>{}}){this.transport=transport;this.event=event;this.reset();}
 reset(){this.stop();this.activeSec=0;this.pauseSec=0;this.nextWater=600;this.pending=[];this.road=null;this.busyRoad=false;this.moving=true;this.advice=null;this.seq=0;this.failed=false;}
 start(){this.reset();this.running=true;this.emit('Banc fictif démarré');}
 emit(message){this.event(message,this);}
 stop(){this.running=false;this.cancel();this.advice=null;}
 cancel(){if(!this.active)return;const a=this.active;this.active=null;this.token=(this.token||0)+1;this.transport.cancel();this.emit('Interrompue : '+a.text);}
 roll(seconds){if(!this.running||!Number.isInteger(seconds)||seconds<=0||seconds>600)return;this.moving=true;this.activeSec+=seconds;while(this.activeSec>=this.nextWater){this.pending.push(this.nextWater);this.nextWater+=600;}this.tick();}
 pause(seconds){if(!this.running||!Number.isInteger(seconds)||seconds<=0||seconds>600)return;this.moving=false;this.pauseSec+=seconds;this.advice=null;this.tick();}
 roadEvent(type){if(!this.running||!Object.hasOwn(ROAD,type))return;this.failed=false;this.busyRoad=true;this.road={kind:'road',id:++this.seq,text:ROAD[type]};this.advice=null;this.tick();}
 clearRoad(){if(!this.running)return;this.road=null;this.busyRoad=false;this.tick();}
 coach(advice){if(!this.running||advice?.source!=='simulation'||!Object.hasOwn(MESSAGES,advice.code)||!this.moving||this.busyRoad||this.failed)return false;const urgent=['reduce','reduceGear'].includes(advice.code);if(this.active?.kind==='road'||(this.active&&!urgent)||(!urgent&&this.pending.length)||this.active?.kind==='urgent')return false;this.advice={kind:urgent?'urgent':'coach',id:++this.seq,text:MESSAGES[advice.code]};this.tick();return true;}
 loss(){this.advice=null;if(['coach','urgent'].includes(this.active?.kind))this.cancel();this.tick();}
 retry(){if(!this.running)return;this.failed=false;this.tick();}
 tick(){if(!this.running)return;const desired=this.road??(!this.busyRoad&&this.moving?(this.advice?.kind==='urgent'?this.advice:this.pending.length?{kind:'water',id:this.pending[0],text:'Hydratation.'}:this.advice):null);
  if(this.active){const a=this.active;if(desired?.kind===a.kind&&desired.id===a.id)return;this.cancel();if(['coach','urgent'].includes(a.kind)&&this.advice?.id===a.id)this.advice=null;}
  if(!desired||this.failed)return;
  // Coaching is never queued for later. GPS and water remain until acknowledged.
  const a=desired;this.active=a;const token=this.token=(this.token||0)+1;this.emit('Début : '+a.text);
  const finish=ok=>{if(this.active!==a||this.token!==token)return;this.active=null;if(['coach','urgent'].includes(a.kind))this.advice=null;if(ok){if(a.kind==='road'&&this.road?.id===a.id)this.road=null;if(a.kind==='water'&&this.pending[0]===a.id)this.pending.shift();this.emit('Terminée : '+a.text);this.tick();}else{this.failed=true;this.emit('Échec vocal : '+a.text);}};
  try{this.transport.speak(a.kind==='water'?a.text:'Simulation. '+a.text,()=>finish(true),()=>finish(false));}catch{finish(false);}
 }
}

// Decision rules for fictitious samples ONLY. One sample/second, explicit phase limits.
export class EffortRules {
 constructor(){this.reset();}
 reset(){this.last=null;this.phase=null;this.key=null;this.since=0;this.sent=false;this.lastAdvice=-Infinity;}
 sample(x){
  const valid=x?.source==='simulation'&&Number.isInteger(x.t)&&x.t>=0&&Number.isFinite(x.hr)&&x.hr>=30&&x.hr<=230&&x.hrFresh===true&&Number.isFinite(x.low)&&Number.isFinite(x.high)&&x.low>=30&&x.high>x.low&&x.high<=230&&Number.isFinite(x.rpm)&&x.rpm>0&&x.rpm<=220&&x.cadFresh===true&&Number.isFinite(x.cadLow)&&Number.isFinite(x.cadHigh)&&x.cadLow>0&&x.cadHigh>=x.cadLow&&x.cadHigh<=220&&x.moving===true&&x.pedaling===true&&x.roadClear===true&&Number.isFinite(x.grade)&&x.grade>=0&&x.phase&&x.pain===false&&Number.isFinite(x.fatigue)&&x.fatigue>=0&&x.fatigue<=10;
  if(!valid){this.key=null;this.sent=false;this.last=null;return null;}
  if(this.last===null||x.t!==this.last+1||x.phase!==this.phase){this.key=null;this.sent=false;}this.last=x.t;this.phase=x.phase;
  let key=null,hold=0;
  if(x.hr>x.high){key=x.rpm<=x.cadLow-3?'reduceGear':'reduce';hold=x.hr>=x.high+10?10:25;}
  else if(x.hr>=x.high-3){key='ceiling';hold=30;}
  else if(x.rpm<=x.cadLow-3){key='easier';hold=30;}
  else if(x.rpm>=x.cadHigh+3&&x.hr>=x.low&&x.hr<=x.high-8&&x.allowIncrease===true&&x.fatigue<=4&&['endurance','cadence','climb','work'].includes(x.phase)){key='harder';hold=30;}
  else if(x.hr<=x.low-5&&x.rpm>=x.cadLow&&x.rpm<=x.cadHigh&&x.allowIncrease===true&&x.fatigue<=4&&x.stable===true&&['endurance','climb','work'].includes(x.phase)){key='increase';hold=90;}
  if(key!==this.key){this.key=key;this.since=x.t;this.sent=false;}
  if(!key||this.sent||x.t-this.since<hold)return null;
  const urgent=key==='reduce'||key==='reduceGear';if(!urgent&&x.t-this.lastAdvice<120)return null;
  this.sent=true;this.lastAdvice=x.t;return {source:'simulation',code:key};
 }
}
// Fully synthetic fixtures; no browser sensors or personal data.
export const sampleBase={source:'simulation',hr:140,low:135,high:150,rpm:90,cadLow:89,cadHigh:91,hrFresh:true,cadFresh:true,moving:true,pedaling:true,roadClear:true,grade:5,phase:'climb',pain:false,fatigue:2,stable:true,allowIncrease:true};
export function generateAdvice(overrides={},seconds=100){const rules=new EffortRules(),out=[];for(let t=0;t<=seconds;t++){const a=rules.sample({...sampleBase,...overrides,t});if(a)out.push(a);}return out;}
export const scenarios=[
 {id:'low',name:'1. Marge d’effort',expected:'« Tu peux augmenter légèrement ton effort. » (plage fictive 135–150, FC 125, cadence 90).'},
 {id:'high',name:'2. Effort trop élevé',expected:'« Réduis ton effort. » (FC fictive 155, limite 150).'},
 {id:'combined',name:'3. Cadence basse et effort élevé',expected:'« Rajoute une dent, réduis ton effort. »'},
 {id:'recovery',name:'4. Récupération : pas de relance',expected:'Silence. Pas d’incitation à augmenter l’effort en récupération.'},
 {id:'road',name:'5. Direction avant conseil sportif',expected:'Conseil éventuellement amorcé, puis « Tournez à droite ». Aucun conseil répété après le virage.'},
 {id:'loss',name:'6. Mesure manquante ou descente',expected:'Silence. Aucune incitation fondée sur une mesure absente ou une descente.'},
 {id:'water',name:'7. Réduction d’effort puis hydratation',expected:'« Réduis ton effort », puis « Hydratation ». Le rappel n’est pas perdu.'},
 {id:'phases',name:'8. Phases d’entraînement',expected:'« Échauffement, roule tranquillement », « Début du travail », « Récupération, relâche ton effort », « Retour au calme », « Entraînement terminé ». Messages courts.'},
 {id:'anticipation',name:'9. Anticipation et alimentation',expected:'« Forte pente, anticipe ton braquet », puis « Pense à t’alimenter ». Événements fictifs.'}
];
const check=(c,m)=>{if(!c)throw Error(m);};
export async function executeScenario(id,p,{idle,delay,alive=()=>true}){
 const step=fn=>{check(alive(),'Essai interrompu');fn();check(!p.failed,'Échec vocal');};
 const done=async()=>{await idle();check(alive()&&!p.failed&&!p.active,'Annonce non terminée');};
 const coach=(code)=>step(()=>check(p.coach({source:'simulation',code}),'Conseil refusé'));
 const inferred=(overrides,code)=>{const a=generateAdvice(overrides);check(a.length===1&&a[0].code===code,'Décision inattendue');coach(code);};
 p.start();
 switch(id){
 case 'low':inferred({hr:125},'increase');await done();break;
 case 'high':inferred({hr:155},'reduce');await done();break;
 case 'combined':inferred({hr:155,rpm:83},'reduceGear');await done();break;
 case 'recovery':check(!generateAdvice({hr:110,phase:'recovery'}).length,'Relance interdite');break;
 case 'road':inferred({hr:155},'reduce');await delay();check(alive()&&p.active?.kind==='urgent','Interruption non démontrée : relancer');step(()=>p.roadEvent('right'));await done();step(()=>p.clearRoad());check(!p.active&&!p.advice,'Conseil répété');break;
 case 'loss':for(const v of [{hrFresh:false},{cadFresh:false},{grade:-3},{moving:false},{roadClear:false}])check(!generateAdvice({hr:125,...v}).length,'Conseil interdit');break;
 case 'water':step(()=>p.roll(599));inferred({hr:155},'reduce');step(()=>p.roll(1));check(p.active?.kind==='urgent'&&p.pending.length===1,'Priorité ou rappel incorrect');await done();check(!p.pending.length,'Rappel perdu');break;
 case 'phases':for(const c of ['warmup','work','recovery','cooldown','end']){coach(c);await done();}break;
 case 'anticipation':for(const c of ['climb','food']){coach(c);await done();}break;
 default:throw Error('Scénario inconnu');
 }
}
export function renderEffortGuide(parent,{beforeStart=()=>{}}={}){
 const q=id=>parent.querySelector(`[data-effort="${id}"]`),owner={};let epoch=0,p=null,running=false,log=[],selected=null;
 const status=t=>q('status').textContent=t;
 const showLog=()=>q('log').textContent=log.join('\n');
 const controls=()=>{for(const b of parent.querySelectorAll('button[data-scenario]'))b.disabled=running;q('stop').disabled=!running;};
 const stop=(message='Essai arrêté. Tu peux relancer le scénario voulu.')=>{epoch++;if(running){running=false;p?.stop();voiceEngine.stop(owner);status(message);controls();showLog();}};
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 async function start(id){
  if(running)return;beforeStart();if(voiceEngine.busy()){status('Une autre annonce est en cours. Arrête les autres bancs vocaux puis réessaie.');return;}
  if(document.hidden)return;const s=scenarios.find(x=>x.id===id);if(!s)return;selected=s;log=[];showLog();q('expected').textContent=s.expected;
  running=true;const e=++epoch;controls();status('Essai en cours : '+s.name+' — écoute les annonces.');
  const alive=()=>running&&e===epoch&&!document.hidden;
  p=new AdaptivePilot({transport:{speak(t,ok,fail){const r=voiceEngine.play(owner,t,success=>success?ok():fail());if(!r.ok)fail();},cancel(){voiceEngine.stop(owner);}},event:t=>{log.push(t);showLog();}});
  try{await executeScenario(id,p,{alive,delay:()=>wait(140),idle:async()=>{const end=Date.now()+44000;while(alive()&&p.active&&!p.failed&&Date.now()<end)await wait(30);}});if(!alive())return;running=false;p.stop();controls();status('Essai terminé. Contrôles du scénario réussis ; compare ce que tu as entendu au résultat attendu.');}
  catch(err){if(!alive())return;stop('Essai à refaire : '+err.message);}
 }
 for(const b of parent.querySelectorAll('button[data-scenario]'))b.onclick=()=>start(b.dataset.scenario);
 q('stop').onclick=()=>stop();
 addEventListener('pagehide',()=>stop('Page quittée : essai interrompu. Relance uniquement ce scénario.'));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('Page masquée : essai interrompu. Relance uniquement ce scénario.');});controls();return {stop};
}
export async function runEffortTests(){
 const results=[];const test=async(name,fn)=>{try{await fn();results.push(['C532 · '+name,true]);}catch(e){results.push(['C532 · '+name,false,e.message]);}};
 const eq=(x,y)=>check(JSON.stringify(x)===JSON.stringify(y),JSON.stringify(x)+' ≠ '+JSON.stringify(y));
 const fixture=()=>{let job=null;const spoken=[],events=[];const p=new AdaptivePilot({transport:{speak(t,ok,fail){spoken.push(t);job={ok,fail};},cancel(){job=null;}},event:t=>events.push(t)});return {p,spoken,events,idle:async()=>{for(let i=0;job&&i<10;i++){const j=job;job=null;j.ok();}},delay:async()=>{},fail:()=>job?.fail()};};
 const expected={low:['increase'],high:['reduce'],combined:['reduceGear'],recovery:[],road:['reduce','right'],loss:[],water:['reduce','water'],phases:['warmup','work','recovery','cooldown','end'],anticipation:['climb','food']};
 for(const s of scenarios)await test(s.name,async()=>{const f=fixture();await executeScenario(s.id,f.p,f);eq(f.spoken,expected[s.id].map(c=>c==='water'?'Hydratation.':'Simulation. '+(c==='right'?ROAD.right:MESSAGES[c])));check(!f.p.active&&!f.p.pending.length,'Annonce restante');if(s.id==='road')check(f.events.some(t=>t.startsWith('Interrompue')),'Interruption absente');});
 for(const [name,v,n,code] of [
 ['Marge avant 90s',{hr:125},89,null],['Marge à 90s',{hr:125},90,'increase'],['Pas de répétition',{hr:125},400,'increase'],['Réduction avant 25s',{hr:155},24,null],['Réduction à 25s',{hr:155},25,'reduce'],['Dépassement important avant 10s',{hr:160},9,null],['Dépassement important à 10s',{hr:160},10,'reduce'],['Marge faible non relancée',{hr:132},200,null],['Plafond non objectif',{hr:148},40,'ceiling'],['Effort correct',{hr:140},200,null],['Cadence basse',{rpm:85},30,'easier'],['Cadence haute marge suffisante',{rpm:95},30,'harder'],['Cadence haute sans marge',{rpm:95,hr:145},100,null],['Interdiction de relance prescrite',{hr:125,allowIncrease:false},200,null],['Fatigue élevée',{hr:125,fatigue:8},200,null],['Douleur',{hr:125,pain:true},200,null],['Échauffement',{hr:125,phase:'warmup'},200,null],['Retour au calme',{hr:125,phase:'cooldown'},200,null],['Données réelles refusées',{source:'live',hr:125},200,null],['Profil instable',{hr:125,stable:false},200,null],['Plage inconnue',{hr:125,low:null},200,null],['Cadence périmée',{hr:125,cadFresh:false},200,null],['FC périmée',{hr:125,hrFresh:false},200,null],['Intersection',{hr:125,roadClear:false},200,null],['Arrêt',{hr:125,pedaling:false},200,null]])await test(name,()=>eq(generateAdvice(v,n).map(a=>a.code),code?[code]:[]));
 await test('Échantillons discontinus ne valident pas durée',()=>{const r=new EffortRules();for(const t of [0,90,180])eq(r.sample({...sampleBase,hr:125,t}),null);});
 await test('Perte de signal remet la durée à zéro',()=>{const r=new EffortRules();for(let t=0;t<90;t++)eq(r.sample({...sampleBase,hr:125,t}),null);eq(r.sample({...sampleBase,hrFresh:false,t:90}),null);eq(r.sample({...sampleBase,hr:125,t:91}),null);});
 await test('Navigation reste prioritaire après échec vocal sportif',()=>{const f=fixture();f.p.start();f.p.coach({source:'simulation',code:'increase'});f.fail();f.p.roadEvent('right');eq(f.p.active.kind,'road');});
 await test('Hydratation interrompue par réduction puis restituée',async()=>{const f=fixture();f.p.start();f.p.roll(600);f.p.coach({source:'simulation',code:'reduce'});eq(f.p.active.kind,'urgent');await f.idle();eq(f.spoken,['Hydratation.','Simulation. Réduis ton effort.','Hydratation.']);});
 await test('Navigation interrompt la réduction sans la répéter',async()=>{const f=fixture();f.p.start();f.p.coach({source:'simulation',code:'reduce'});f.p.roadEvent('right');await f.idle();f.p.clearRoad();eq(f.spoken,['Simulation. Réduis ton effort.','Simulation. Tournez à droite.']);});
 await test('GPS bloque toute nouvelle relance',()=>{const f=fixture();f.p.start();f.p.roadEvent('right');eq(f.p.coach({source:'simulation',code:'reduce'}),false);});
 await test('Pas de conseil en pause',()=>{const f=fixture();f.p.start();f.p.pause(300);eq(f.p.coach({source:'simulation',code:'increase'}),false);});
 await test('Refus de données réelles dans arbitre',()=>{const f=fixture();f.p.start();eq(f.p.coach({source:'live',code:'reduce'}),false);});
 return results;
}
