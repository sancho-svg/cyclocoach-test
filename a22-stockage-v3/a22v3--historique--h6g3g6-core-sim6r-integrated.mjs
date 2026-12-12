import {initial as rangeInitial,step as rangeStep,bandOf,grid,zone,wording,eligible as rangeEligible,frame} from './a22v3--historique--h6g3g6-core-sim6r-range.mjs';
import {EASIER,HARDER,exampleContext} from './a22v3--historique--h6g3g6-core-sim6r-gear.mjs';
import {CONFIRM} from './a22v3--historique--h6g3g6-core-sim6r-recovery.mjs';
import {HYDRATION} from './a22v3--historique--h6g3g6-core-sim6r-core.mjs';
import {priority} from './a22v3--historique--h6g3g6-core-sim6r-voice.mjs';
// Marge expérimentale en points de pourcentage, uniquement entre classes de montée.
const lower=[-25,-.5,.5,2.5,4.5,6.5,8.5,10.5];
const upper=[-.5,.5,2.5,4.5,6.5,8.5,10.5,25];
const representative=[-2,0,1,3,5,7,9,11];
export const hysteresis=.2;
export function heldBand(p,old){const raw=bandOf(p);return raw!==null&&raw>=2&&old>=2&&Math.abs(raw-old)===1&&p>=lower[old]-hysteresis&&p<=upper[old]+hysteresis?old:raw;}
const gearOK=(l,f)=>!!(l?.direction&&l.band>=1&&l.context&&f.gps===true&&f.cadFresh===true&&f.heartFresh===true&&Number.isFinite(f.heart)&&f.heart>=40&&Number.isFinite(f.speed)&&f.speed>=5&&f.gearContext?.fresh===true&&f.gearContext.safe===true&&f.gearContext.phase==='stable'&&f.gearContext.fatigue==='faible'&&f.gearContext.shiftPossible!==false&&Number.isFinite(f.gearContext.effortCeiling)&&f.gearContext.effortCeiling>=80&&f.gearContext.effortCeiling<=220&&f.heart<f.gearContext.effortCeiling-5);
const gap=l=>l.direction==='basse'?l.range[0]-l.mean:l.direction==='haute'?l.mean-l.range[1]:0;
const inIdeal=l=>l?.zone==='idéale'&&zone(l.range,l.cadence)==='idéale';
export function controller(log=()=>{},clock=null,snapshot=null){let s=rangeInitial(),f=null,e=null,pending=[],active=null,seq=0,lastCad=-Infinity,lastGear=-Infinity,gearBlocked=false,lastDrink=0,stopped=false,holdSince=null,rawStableSince=null,priorRaw=null;
 if(snapshot!==null){const x=structuredClone(snapshot);if(x.schema!==1)throw Error('État régulateur incompatible');({s,f,e,pending,active,seq,lastCad,lastGear,gearBlocked,lastDrink,stopped,holdSince,rawStableSince,priorRaw}=x);}
 const now=()=>clock?clock():s.t;const emit=(event,more={})=>log({t:s.t,event,...more});const cancel=(reason)=>{if(e){emit('fin du suivi',{episode:e.id,reason,gearDelivered:e.gearDelivered,confirmed:e.confirmed});e=null;}};
 const valid=()=>!!(s.last?.key&&s.last.context&&s.last.mean!==null&&s.last.motion==='pedalage');
 const eligible=m=>{const l=s.last;if(!m||!l||s.t<m.t||stopped)return false;if(m.type==='hydratation')return s.t-m.t<=120;if(m.type==='navigation')return f.gps===true&&s.t-m.t<=10;if(!valid()||m.key!==l.key||s.t-m.t>10)return false;
 if(m.type==='cadence')return rangeEligible(m,l)&&now()-lastCad>=60;
 if(!e||m.episode!==e.id)return false;
 if(m.type==='braquet')return e.finished!==null&&now()-e.finished>=30&&e.gearAllowed&&!e.gearDelivered&&gearOK(l,f)&&l.direction===e.side&&m.direction===e.side&&m.text===(e.side==='basse'?EASIER:HARDER)&&!e.improving&&now()-lastGear>=120;
 if(m.type==='confirmation')return !e.confirmed&&e.finished!==null&&e.inSince!==null&&now()-e.inSince>=5&&inIdeal(l)&&m.text===CONFIRM;return false;};
 function offer(m){if(!eligible(m)||active?.type===m.type||pending.some(x=>x.type===m.type))return false;pending.push(m);emit('proposition',{message:m});return true;}
 function prune(){pending=pending.filter(m=>{if(eligible(m))return true;emit('proposition écartée',{message:m});return false;});}
 return {snapshot(){return structuredClone({schema:1,s,f,e,pending,active,seq,lastCad,lastGear,gearBlocked,lastDrink,stopped,holdSince,rawStableSince,priorRaw})},tick(next,prescription=grid,version='DEMO-1'){if(stopped)throw Error('session arrêtée');const prior=s,raw=next.gps===true?bandOf(next.slope):null;const contiguous=next.t-prior.t===1;let held=contiguous&&raw!==null?heldBand(next.slope,prior.band):raw;if(!contiguous||raw===null){holdSince=null;rawStableSince=null;priorRaw=null;}if(raw!==priorRaw||rawStableSince===null)rawStableSince=next.t;priorRaw=raw;if(raw!==null&&held!==raw){if(holdSince===null)holdSince=next.t;if(next.t-holdSince>=45){held=raw;holdSince=null;}}else if(raw===null||next.t-rawStableSince>=3||prior.band===null)holdSince=null;const use=raw!==null&&held!==raw;f=next;s=rangeStep(prior,use?{...next,slope:representative[held]}:next,prescription,version);const l=s.last;l.rawSlope=next.slope;l.rawBand=raw;l.hysteresisHeld=use;
 if(!valid()||s.t-prior.t!==1||e&&e.key!==l.key){cancel('mesure, pente, cible ou continuité invalide');}
 if(valid()&&!l.direction)gearBlocked=false;
 if(e?.confirmed&&l.direction)cancel('nouvel écart après confirmation');
 if(e){if(l.direction&&l.direction!==e.side)cancel('écart opposé');else{
 if(e.gearAllowed&&(!gearOK(l,f)||l.direction!==e.side||Math.abs(f.slope-e.slope)>1||Math.abs(f.speed-e.speed)>3)){e.gearAllowed=false;emit('fin du suivi braquet',{episode:e.id,reason:'tolérance ou contexte modifié',diffusé:e.gearDelivered});}
 if(e.finished!==null){if(inIdeal(l)){if(e.inSince===null){e.inSince=now();emit('retour idéal observé',{episode:e.id});}}else e.inSince=null;
 if(e.gearAllowed){e.samples.push({t:s.t,gap:gap(l)});e.samples=e.samples.filter(a=>s.t-a.t<=8);e.improving=e.samples[0].gap-gap(l)>=2;}
 }}}
 prune();if(next.nav)offer({type:'navigation',text:next.nav,t:s.t});if(next.drink||(!next.externalHydration&&s.t>=lastDrink+600)){if(offer({type:'hydratation',text:HYDRATION,t:s.t}))lastDrink=s.t;}
 if(l.candidate&&(!e||e.finished!==null&&now()-lastCad>=60&&l.direction))offer(l.candidate);
 if(e&&e.finished!==null){if(e.gearAllowed&&!e.gearProposed&&!e.gearDelivered&&!e.improving&&now()-e.finished>=30&&now()-lastGear>=120){const m={type:'braquet',text:e.side==='basse'?EASIER:HARDER,t:s.t,key:e.key,direction:e.side,episode:e.id};if(offer(m))e.gearProposed=true;}
 if(!e.confirmProposed&&!e.confirmed&&e.inSince!==null&&now()-e.inSince>=5){if(offer({type:'confirmation',text:CONFIRM,t:s.t,key:e.key,episode:e.id}))e.confirmProposed=true;}}
 return l;},
 take(){prune();if(active||stopped)return null;pending.sort((a,b)=>priority[a.type]-priority[b.type]||a.t-b.t);active=pending.shift()??null;return active;},
 start(m){if(active!==m||m.started||!eligible(m))return false;m.started=true;emit('début',{type:m.type,text:m.text});if(m.type==='cadence'){lastCad=now();cancel('nouvelle correction');e={id:++seq,key:m.key,side:m.direction,m,finished:null,inSince:null,gearAllowed:gearOK(s.last,f)&&!gearBlocked&&now()-lastGear>=120,gearProposed:false,gearDelivered:false,confirmProposed:false,confirmed:false,slope:f.slope,speed:f.speed,samples:[],improving:false};}else if(m.type==='braquet'){e.gearDelivered=true;gearBlocked=true;lastGear=now();emit('rapport engagé inconnu',{changement:'non observé'});}else if(m.type==='confirmation')e.confirmed=true;return true;},
 finish(m,ok=true){if(active!==m)return false;active=null;emit(ok&&m.started?'fin technique':'lecture annulée',{type:m.type,text:m.text});if(m.type==='cadence'&&e?.m===m){if(ok&&m.started&&valid()&&s.last.key===e.key){e.finished=now();e.samples=[{t:s.t,gap:gap(s.last)}];}else cancel('correction non terminée');}return true;},
 interrupt(){cancel('interruption');pending=[];active=null;s=rangeInitial();holdSince=null;rawStableSince=null;priorRaw=null;f=null;},
 stop(reason='fin'){cancel(reason);pending=[];active=null;stopped=true;emit('arrêt',{reason});},get last(){return s.last;},get state(){return s;},get active(){return active;},get pending(){return pending.length;},get episode(){return e?{...e,m:undefined}:null;}};
}
const F=(t,p,c,extra={})=>frame(t,p,c,{heart:136,heartFresh:true,speed:18,gearContext:{...exampleContext},...extra});
const make=(name,p,wrong,right,kind,expected)=>({name,expected,frames:Array.from({length:90},(_,i)=>{const t=i+1;let c=t>=70?right:wrong,extra={};if(kind==='early'&&t>=30)c=right;if(kind==='tol'&&t>=30)c=p===0?98:87;if(kind==='loss'&&t>=38){c=null;extra.cadFresh=false;}if(kind==='unsafe'&&t>=38)extra.gearContext={...exampleContext,safe:false};if(kind==='shift'&&t>=35){return F(t,0,94);}if(kind==='priority'&&t===17){extra.nav='Attention, tourner à droite.';extra.drink=true;}return F(t,p,c,extra);})});
const low=wording([89,91]),high=wording([93,96]);
export const scenarios=[make('Montée : correction, rajoute une dent, confirmation',5,80,90,'normal',[low,EASIER,CONFIRM]),make('Plat : correction, enlève une dent, confirmation',0,105,94,'normal',[high,HARDER,CONFIRM]),make('Retour rapide idéal : pas de braquet',5,80,90,'early',[low,CONFIRM]),make('Retour dans la tolérance : ni braquet ni confirmation',5,80,90,'tol',[low]),make('Perte de cadence : annulation',5,80,90,'loss',[low]),make('Contexte braquet défavorable : pas de braquet',5,80,90,'unsafe',[low,CONFIRM]),make('Changement de pente : ancien épisode annulé',5,80,90,'shift',[low]),make('Navigation et hydratation prioritaires',5,80,90,'priority',['Attention, tourner à droite.',HYDRATION,low,EASIER,CONFIRM]),{name:'Frontière 6,5 % : catégorie maintenue',expected:[],frames:Array.from({length:40},(_,i)=>F(i+1,i<10?5:i%2?6.49:6.51,90))}];
// Temps vocal fictif explicite, non une mesure de synthèse réelle.
export function simulate(frames,log=()=>{}){let events=[],c=controller(x=>{events.push(x);log(x);}),end=Infinity;for(const f of frames){c.tick(f);if(c.active&&f.t>=end)c.finish(c.active);const m=c.take();if(m){if(c.start(m))end=f.t+(m.type==='cadence'?5:3);else c.finish(m,false);}}return {c,events,texts:events.filter(x=>x.event==='début').map(x=>x.text)};}
export function tests(){const cases=[];const add=(name,fn)=>cases.push([name,fn]);const run=(j)=>simulate(scenarios[j].frames);for(let j=0;j<scenarios.length;j++)add('Scénario intégré : '+scenarios[j].name,()=>JSON.stringify(run(j).texts)===JSON.stringify(scenarios[j].expected));
 for(const [p,b,w] of [[6.51,4,4],[6.71,4,5],[6.49,5,5],[6.29,5,4],[.49,2,1],[-.51,1,0],[null,4,null],[26,4,null]])add(`Frontière ${p}, précédente ${b} → ${w}`,()=>heldBand(p,b)===w);
 add('Frontière oscillante : cible maintenue',()=>run(8).c.last.band===4&&run(8).c.state.transition===3);
 add('Perte GPS ne conserve pas classe',()=>{const c=run(8).c;c.tick(F(41,6.49,90,{gps:false}));return c.last.band===null&&c.last.mean===null;});
 add('Sortie de marge impose stabilisation',()=>{const c=run(8).c;c.tick(F(41,7,88));return c.last.band===null;});
 add('Mesures brutes et classe retenue visibles',()=>{const c=run(8).c;return c.last.rawSlope===6.49&&c.last.cadence===90;});
 add('Braquet au moins 30 s après fin',()=>{let x=run(0).events;return x.find(a=>a.event==='début'&&a.type==='braquet').t-x.find(a=>a.event==='fin technique'&&a.type==='cadence').t>=30;});
 add('Confirmation après cinq secondes idéales',()=>{let x=run(0).events;return x.find(a=>a.event==='début'&&a.type==='confirmation').t-x.find(a=>a.event==='retour idéal observé').t>=5;});
 add('Pas de rapport inventé',()=>run(0).events.some(x=>x.event==='rapport engagé inconnu'&&x.changement==='non observé'));
 add('Pas de chevauchement',()=>{let a=0;return run(7).events.every(x=>{if(x.event==='début')a++;if(x.event==='fin technique')a--;return a>=0&&a<=1;});});
 add('Ancienne fin refusée',()=>{let c=controller();for(let t=1;t<=17;t++)c.tick(F(t,5,80));let m=c.take();c.start(m);return !c.finish({...m})&&c.active===m;});
 add('Départ invalidé après perte de mesure',()=>{let c=controller();for(let t=1;t<=17;t++)c.tick(F(t,5,80));let m=c.take();c.tick(F(18,5,null,{cadFresh:false}));return !c.start(m);});
 add('Aucune confirmation après échec vocal',()=>{let c=controller();for(let t=1;t<=17;t++)c.tick(F(t,5,80));let m=c.take();c.start(m);c.finish(m,false);for(let t=18;t<=40;t++)c.tick(F(t,5,90));return !c.take();});
 add('FC inconnue interdit braquet',()=>!simulate(scenarios[0].frames.map(f=>({...f,heartFresh:false}))).texts.includes(EASIER));
 add('Rapport impossible interdit braquet',()=>!simulate(scenarios[0].frames.map(f=>({...f,gearContext:{...f.gearContext,shiftPossible:false}}))).texts.includes(EASIER));
 add('Fatigue inconnue interdit braquet',()=>!simulate(scenarios[0].frames.map(f=>({...f,gearContext:{...f.gearContext,fatigue:null}}))).texts.includes(EASIER));
 add('Arrêt efface toute file',()=>{let c=controller();for(let t=1;t<=17;t++)c.tick(F(t,5,80));let m=c.take();c.stop();return c.pending===0&&!c.active&&!c.finish(m);});
 add('Changement de prescription annule épisode',()=>{let c=controller();for(let t=1;t<=17;t++)c.tick(F(t,5,80));let m=c.take();c.start(m);c.finish(m);c.tick(F(18,5,80),grid,'V2');return c.episode===null;});
 add('Nouvelle correction possible après 60 s',()=>{let x=simulate(Array.from({length:110},(_,i)=>F(i+1,5,80)));let a=x.events.filter(y=>y.event==='début'&&y.type==='cadence');return a.length===2&&a[1].t-a[0].t>=60;});
 add('Retour en tolérance annule le braquet en attente',()=>{let c=controller();for(let t=1;t<=17;t++)c.tick(F(t,5,80));let m=c.take();c.start(m);c.finish(m);for(let t=18;t<=47;t++)c.tick(F(t,5,80));let b=c.take();for(let t=48;t<=55;t++)c.tick(F(t,5,87));return b?.type==='braquet'&&!c.start(b);});
 add('Maintien borné : 45 secondes maximum sans stabilisation brute',()=>{let c=controller();for(let t=1;t<=60;t++)c.tick(F(t,t<11?5:t%2?6.51:6.49,90));return c.state.transition>3;});
 return cases.map(([name,fn])=>{try{return {name:'SIM2.3D2 — '+name,ok:!!fn()};}catch(e){return {name:'SIM2.3D2 — '+name,ok:false,error:String(e)};}});}
export function timingTests(){const out=[];function check(name,fn){try{out.push({name:'SIM2.3D3 — '+name,ok:!!fn()});}catch(e){out.push({name:'SIM2.3D3 — '+name,ok:false,error:String(e)});}}function test(delta){let clock=0,c=controller(()=>{},()=>clock);for(let t=1;t<=17;t++){clock=t-1;c.tick(F(t,5,80));}const m=c.take();c.start(m);clock=20.472;for(let t=18;t<=21;t++)c.tick(F(t,5,80));c.finish(m);for(let t=22;t<=50;t++){clock=t-1;c.tick(F(t,5,80));}clock=20.472+delta;c.tick(F(51,5,80));return c.take()?.type==='braquet';}check('29,999 secondes : braquet refusé',()=>!test(29.999));check('30,001 secondes : braquet autorisé',()=>test(30.001));return out;}
