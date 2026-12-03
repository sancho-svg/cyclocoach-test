import {prepare,initial,step,pause,current,nextManeuver,mapScale,announce,acknowledge,deviation,candidateLocal,startReturn,rejoin} from './h6g3g6c453-nav.mjs';
import {demoFixture,turnsFixture} from './h6g3g6c453-tests.mjs';
import {xy} from './h6g3g6c45-reroute.mjs';
import {buildLocal,generated,handoff,prescriptionAt,unifiedFixture} from './h6g3g6c62-unified.mjs';
import {listGPX} from './h6g3g6c46-gpx.mjs';
import {renderMap} from './h6g3g6c442-ui.mjs';
const modes={trace:'Sur le tracé',return:'Raccordement',off:'Hors parcours','attente-retour':'Retour à confirmer',arrivee:'Arrivée'};
const reading=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max?Math.round(n):null;
export const clock=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
export function dashboard(ctx,s,{rpm=null,bpm=null}={}){
 if(ctx.simulationOnly!==true||ctx.navigationValidated!==false)throw Error('Contexte non simulé refusé');
 const q=current(ctx,s),m=nextManeuver(ctx,s),seg=ctx.strategy.segments.find(v=>s.km*1000>=v.startM&&s.km*1000<v.endM),a=announce(ctx,s);
 const moving=['trace','return'].includes(s.mode),target=moving&&s.mode==='trace'?q.target:null,pres=prescriptionAt(ctx,s);
 return {simulation:true,mode:s.mode,modeLabel:modes[s.mode]??'Indisponible',target:target?.join('–')??'—',source:target?(ctx.source==='coach'?'Prescription transférée · indicative':(seg?.source??'provisoire')+' · profil estimé'):'Aucune cible imposée',grade:s.mode==='trace'?q.grade:'Inconnue',rpm:reading(rpm,1,220),bpm:reading(bpm,30,240),hrTarget:pres.hrTarget?pres.hrTarget.join('–')+' bpm · indicative':'Non calculée',remainingM:q.remainingM,returnRemainingM:s.mode==='return'?Math.max(0,s.returnPath.length-s.returnM):null,activeSec:s.activeSec,pauseSec:s.pauseSec,water:s.mode==='arrivee'?'Terminé':s.pending?`${s.pending} en attente`:clock(q.nextHydrationSec),direction:m?m.label:modes[s.mode],symbol:m?.symbol||(s.mode==='arrivee'?'✓':moving?'↑':'!'),distanceM:m?Math.round(m.distanceM):null,near:!!m?.near,scale:mapScale(m),p:q.p,heading:q.heading,announcement:a?.text??'Aucune annonce candidate',speed:moving?'15 km/h (hypothèse)':'—',phase:pres.phase??'Non prescrite',routeLabel:seg?.label??'Inconnue'};
}
function fixture(which){const f=which==='turn'?turnsFixture():demoFixture();return {...prepare(f.item,f.strategy,1000,f.records),fixture:true,source:'demo',routeName:'Parcours fictif'};}
export function renderDashboard(root,{beforeStart=()=>{}}={}){
 const q=k=>root.querySelector('[data-dash="'+k+'"]');let ctx=null,s=null,rpm=null,bpm=null,items=[],coach=null,generation=0;
 const keys=['step','pause','deviation','return','rejoin','ack','readings','clear'];
 function draw(){for(const k of keys)q(k).disabled=!ctx;if(!ctx){for(const k of ['modeLabel','target','source','grade','hrTarget','water','phase','speed','direction','symbol','announcement','rpm','bpm','remaining','returnRemaining','active','pauseTime'])q(k).textContent='—';q('distance').textContent='';q('directionBox').classList.remove('near');q('map').getContext('2d').clearRect(0,0,640,420);q('routeName').textContent='Aucun parcours actif';return;}q('routeName').textContent=(ctx.fixture?'FICTIF · ':'LOCAL · ')+(ctx.source==='coach'?'Coach : ':ctx.source==='gpx'?'GPX : ':'')+ctx.routeName;const d=dashboard(ctx,s,{rpm,bpm});for(const k of ['modeLabel','target','source','grade','hrTarget','water','phase','speed','direction','symbol','announcement'])q(k).textContent=d[k];q('rpm').textContent=d.rpm??'—';q('bpm').textContent=d.bpm??'—';q('remaining').textContent=(d.remainingM/1000).toFixed(2)+' km';q('returnRemaining').textContent=d.returnRemainingM===null?'—':Math.round(d.returnRemainingM)+' m';q('active').textContent=clock(d.activeSec);q('pauseTime').textContent=clock(d.pauseSec);q('distance').textContent=d.distanceM===null?'':d.distanceM+' m';q('directionBox').classList.toggle('near',d.near);q('step').disabled=!['trace','return'].includes(s.mode);q('pause').disabled=!['trace','return'].includes(s.mode);q('deviation').disabled=s.mode!=='trace';q('return').disabled=s.mode!=='off';q('rejoin').disabled=s.mode!=='attente-retour';q('ack').disabled=!announce(ctx,s);
 const c=q('map').getContext('2d');c.fillStyle='#e7eee8';c.fillRect(0,0,640,420);c.save();c.translate(320,270);c.rotate(-d.heading);c.scale(d.scale,d.scale);c.translate(-d.p[0],-d.p[1]);c.beginPath();for(const w of ctx.raw.elements){if(w.type!=='way'||!w.tags?.highway)continue;w.geometry.forEach((p,i)=>{const a=xy(ctx.m,p);if(i)c.lineTo(...a);else c.moveTo(...a);});}c.strokeStyle='#a5adb0';c.lineWidth=3/d.scale;c.stroke();function lines(edges,color){c.beginPath();for(const e of edges){c.moveTo(...e.a);c.lineTo(...e.b);}c.strokeStyle=color;c.lineWidth=7/d.scale;c.stroke();}lines(ctx.m.edges,'#1565c0');if(s.returnPath)lines(s.returnPath.edges,'#27834d');c.restore();c.beginPath();c.moveTo(320,235);c.lineTo(344,291);c.lineTo(320,280);c.lineTo(296,291);c.closePath();c.fillStyle='#074fb5';c.fill();c.strokeStyle='white';c.lineWidth=3;c.stroke();c.fillStyle='#172e43';c.font='18px system-ui';c.fillText(ctx.fixture?'SIMULATION · RÉSEAU FICTIF':'SIMULATION · © OpenStreetMap',12,26);
 }
 function act(fn){try{if(!ctx)throw Error('Choisir un scénario');fn();q('status').textContent='Simulation uniquement. Aucun GPS ni capteur réel.';draw();}catch(e){q('status').textContent='Action refusée : '+e.message;}}
 function reset(){generation++;ctx=s=rpm=bpm=null;draw();}
 function activate(c){beforeStart();ctx=c;s=initial();rpm=bpm=null;q('status').textContent='Simulation prête. Mesures absentes par défaut.';draw();}
 function load(which){reset();try{activate(which==='gpx'||which==='coach'?unifiedFixture(which).ctx:fixture(which));}catch(e){q('status').textContent=e.message;}}
 const opts=()=>({fatigue:q('fatigue').value===''?null:Number(q('fatigue').value),pain:q('pain').checked,radius:Number(q('radius').value)});
 async function local(src){reset();const token=generation;q('status').textContent='Lecture locale des cartes et préparation…';try{const x=await buildLocal(src,opts());if(token===generation)activate(x.ctx);}catch(e){if(token===generation)q('status').textContent='Préparation refusée : '+e.message;}}
 function coachSet(h){const x=generated(h);coach=h;q('coachStatus').textContent='Transfert local : '+x.item.name+' · '+x.originalKm.toFixed(2)+' km coach · prescription indicative non validée.';q('coachPrepare').disabled=q('coachMap').disabled=q('coachExport').disabled=false;}
 function clearMap(){const holder=q('mapHolder');const stop=[...holder.querySelectorAll('button')].find(b=>b.textContent==='Interrompre');stop?.click();holder.replaceChildren();}
 function coachClear(){coach=null;q('coachStatus').textContent='Aucun transfert chargé.';q('coachPrepare').disabled=q('coachMap').disabled=q('coachExport').disabled=true;clearMap();}
 q('gpxDemo').onclick=()=>load('gpx');q('coachDemo').onclick=()=>load('coach');
 q('gpxList').onclick=async()=>{reset();const token=generation;try{const entries=await listGPX();if(token!==generation)return;items=entries.flatMap(e=>e.parsed.items.map(item=>({item,label:e.name+' · '+(item.name||item.type)})));q('gpxSelect').replaceChildren();for(const [i,x] of items.entries()){const o=document.createElement('option');o.value=i;o.textContent=x.label;q('gpxSelect').append(o);}q('gpxPrepare').disabled=!items.length;q('status').textContent=items.length+' tracé(s) local(aux). Choisir puis préparer.';}catch(e){q('status').textContent=e.message;}};
 q('gpxPrepare').onclick=()=>{const x=items[Number(q('gpxSelect').value)];if(x)local({kind:'gpx',item:x.item});};
 q('coachFile').onchange=async()=>{reset();coachClear();const token=generation;const file=q('coachFile').files?.[0];if(!file)return;try{if(file.size>20*1024*1024)throw Error('Transfert trop volumineux.');const h=JSON.parse(await file.text());if(token===generation)coachSet(h);}catch(e){if(token===generation)q('coachStatus').textContent='Refus : '+e.message;}};
 q('coachRead').onclick=async()=>{reset();coachClear();const token=generation;q('coachStatus').textContent='Lecture explicite du candidat sauvegardé (module C19, connexion éventuellement nécessaire)…';try{const {prepare}=await import('./h6g3g6c19-dynamic.mjs');const x=await prepare({getItem:k=>localStorage.getItem(k)});if(token===generation)coachSet(handoff(x));}catch(e){if(token===generation)q('coachStatus').textContent='Transfert indisponible : '+e.message+' · Aucun changement effectué par C62.';}};
 q('coachExport').onclick=()=>{if(!coach)return;const u=URL.createObjectURL(new Blob([JSON.stringify(coach)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='cyclocoach-transfert-coach-c62.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000);};
 q('coachPrepare').onclick=()=>{if(coach)local({kind:'coach',handoff:coach});};q('coachMap').onclick=()=>{if(!coach)return;try{const holder=q('mapHolder');clearMap();renderMap(generated(coach).item,holder);holder.querySelector('details').open=true;}catch(e){q('coachStatus').textContent=e.message;}};
 for(const k of ['fatigue','pain','radius','gpxSelect'])q(k).onchange=()=>{reset();q('status').textContent='Paramètres modifiés : préparer de nouveau.';};
 
 q('flat').onclick=()=>load('demo');q('turn').onclick=()=>load('turn');q('step').onclick=()=>act(()=>{s=step(ctx,s,30);});q('pause').onclick=()=>act(()=>{s=pause(s,300);});q('deviation').onclick=()=>act(()=>{s=deviation(ctx,s);});q('return').onclick=()=>act(()=>{s=startReturn(ctx,s,candidateLocal(ctx,s));});q('rejoin').onclick=()=>act(()=>{s=rejoin(s);});q('ack').onclick=()=>act(()=>{const a=announce(ctx,s);if(a)s=acknowledge(s,a);});q('readings').onclick=()=>act(()=>{rpm=90;bpm=136;});q('clear').onclick=()=>act(()=>{rpm=bpm=null;});draw();
}
export function runUnifiedTests(){const out=[],t=(n,f)=>{try{if(!f())throw Error('Résultat incorrect');out.push(['C62 · '+n,true]);}catch(e){out.push(['C62 · '+n,false,e.message]);}};const a=unifiedFixture('gpx'),b=unifiedFixture('coach'),i=initial(),g=a.ctx,c=b.ctx;
 const rejects=f=>{try{f();return false;}catch{return true;}};
 t('Origines distinctes',()=>g.source==='gpx'&&c.source==='coach');
 t('Même moteur et géométrie',()=>JSON.stringify(g.m)===JSON.stringify(c.m));
 t('Même déplacement',()=>step(g,i,90).km===step(c,i,90).km);
 t('Même compteur hydratation',()=>dashboard(g,step(g,i,90)).water===dashboard(c,step(c,i,90)).water);
 t('GPX sans FC inventée',()=>dashboard(g,i).hrTarget==='Non calculée');
 t('Coach cadence transférée',()=>dashboard(c,i).target==='88–90');
 t('GPX grille provisoire',()=>dashboard(g,i).target==='89–91'&&dashboard(g,i).source.includes('provisoire'));
 t('Coach échauffement',()=>dashboard(c,i).phase==='Échauffement'&&dashboard(c,i).hrTarget==='108–125 bpm · indicative');
 t('Coach travail',()=>dashboard(c,step(c,i,600)).phase==='Travail principal');
 t('Coach retour au calme temporel',()=>dashboard(c,{...i,activeSec:1800}).phase==='Retour au calme');
 t('Coach retour au calme kilométrique',()=>dashboard(c,{...i,km:8.1}).phase==='Retour au calme');
 t('Pause exclue des phases',()=>dashboard(c,pause(i,300)).phase==='Échauffement'&&dashboard(c,pause(i,300)).water==='10:00');
 t('Hors trace sans cadence et FC',()=>{const d=dashboard(c,deviation(c,i));return d.target==='—'&&d.hrTarget==='Non calculée';});
 t('Raccordement sans rattrapage',()=>{const o=deviation(c,i),r=startReturn(c,o,candidateLocal(c,o));return dashboard(c,r).phase.includes('pas de rattrapage')&&dashboard(c,r).hrTarget==='Non calculée';});
 t('Retour conserve horloge',()=>{const o=deviation(c,i),r=startReturn(c,o,candidateLocal(c,o)),s=rejoin(step(c,r,600));return s.activeSec>0&&dashboard(c,s).water!=='10:00';});
 t('Arrivée sans consigne',()=>{const d=dashboard(c,{...i,km:c.m.km,mode:'arrivee'});return d.target==='—'&&d.hrTarget==='Non calculée'&&d.phase==='Arrivée';});
 t('Refus transfert vide',()=>rejects(()=>generated({})));
 t('Refus candidat non admissible',()=>rejects(()=>handoff({report:{selection:{admissible:false}}})));
 t('Mesures absentes indépendantes de la source',()=>[g,c].every(x=>dashboard(x,i).rpm===null&&dashboard(x,i).bpm===null));
 t('Refus contexte GPS réel',()=>rejects(()=>dashboard({...c,simulationOnly:false},i)));
 t('Aucune validation navigation',()=>[g,c].every(x=>x.navigationValidated===false&&x.simulationOnly===true));
 return out;}
