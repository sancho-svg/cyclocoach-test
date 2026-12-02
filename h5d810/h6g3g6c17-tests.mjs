import {tests as previous} from './h6g3g6c16-tests.mjs';
import {elevationAudit,planProposal,prepare,VERSION,COACH} from './h6g3g6c17-audit.mjs';
import {offset,distance} from './h6g3g1-routes.mjs';
import {profile,speedModel} from './h6g3g2-profile.mjs';
import {encode,KEY} from './h6g3g6c13-store.mjs';
import {manualPoint} from './h6g3e2-location.mjs';
import {TRACK} from './h6g3g53e-phases.mjs';
const now=new Date('2026-12-02T10:00:00'),day='2026-12-03',o={lat:48,lon:0},t={minKm:5,maxKm:9,minD:155,maxD:330,minutes:24,speed:22},model=speedModel([],{now:+now,reference:22});
const data={rows:[{id:'a'.repeat(64),report:{date:new Date(+now-3*86400000).toISOString(),activity:{type:'road'},summary:{seconds:5400,elapsed:5400,km:32,gain:180,speed:21.3},bands:[]}}],settings:[]};
const state=(j={},d=day)=>JSON.stringify({version:1,days:{[d]:true},journal:j});
const opts={day,now,rawState:state(),tracking:null,legacy:null,data};
function route(pts,climb=182){return {label:'Synthétique',pts,km:pts.slice(1).reduce((s,p,i)=>s+distance(pts[i],p),0)/1000,climb};}
const q=(m,e)=>({...offset(o,90,m),ele:e});const a=route([q(0,100),q(100,105),q(200,100),q(300,null),q(400,110),q(800,120),q(820,120)]);const p=profile(a,model,t,+now),audit=elevationAudit(a,p);
function raw(){const a=offset(o,0,98.78),b=offset(a,90,1200),c=offset(b,0,1000),d=offset(c,270,2400),e=offset(d,180,1000),r=route([o,a,b,c,d,e,a,o].map(p=>({...p,ele:100})));const cand={label:r.label,points:[o,a,b,c,o]};return encode({session:{origin:manualPoint(o.lat,o.lon,+now),target:t,rounds:[{batch:1,cands:[cand,{...cand,label:'Autre 1'},{...cand,label:'Autre 2'}],entries:[{route:r,candidate:cand}],requests:1,errors:[]}],repairStarted:false},point:manualPoint(o.lat,o.lon,+now),model,start:new Date(day+'T10:00:00').toISOString()});}
const snap=raw();const store={getItem:k=>k===KEY?snap:k===COACH?state():null,setItem(){throw Error('Écriture');},removeItem(){throw Error('Effacement');}};
export async function tests(){const old=await previous(),details=[...old.details];async function check(nom,f){try{if(!await f())throw Error('Résultat inattendu');details.push({nom,ok:true});}catch(e){details.push({nom,ok:false,erreur:e.message});}}
await check('D+ routeur conservé',()=>audit.deniveleRouteur===182&&audit.deniveleProfil100m===p.ascent&&!audit.referenceValidee);
await check('D+ brut distinct',()=>audit.deniveleBrutSommets===15&&audit.deniveleBrutAretesCourtes===5);
await check('Diagnostic écart',()=>audit.alerteEcart&&audit.ecartMetres===p.ascent-182);
await check('Altitude manquante mesurée',()=>audit.metresAretesAltitudeAbsente>199);
await check('Espacement long mesuré',()=>audit.metresAretesLongues>399);
await check('Causes partitionnent les lacunes',()=>Math.abs(Object.values(audit.causesMetres).reduce((a,b)=>a+b,0)-audit.metresPentesInconnues)<1e-6);
await check('Prévision moteur existant',()=>{const x=planProposal(opts);return x.state==='provisional'&&x.plan.minutes===90&&x.diagnostic.dateFuture&&x.plan.blocks.length===3;});
await check('Pas de disponibilité',()=>planProposal({...opts,rawState:state({},'2026-12-04')}).state==='unavailable');
await check('Pas de planning',()=>planProposal({...opts,rawState:null}).state==='missing');
await check('Pas de données',()=>planProposal({...opts,data:null}).state==='missing');
await check('Pas de séance récente',()=>planProposal({...opts,data:{...data,rows:[]}}).state==='missing');
await check('Date passée',()=>planProposal({...opts,day:'2026-12-01'}).state==='past');
await check('Suivi invalide non remplacé',()=>planProposal({...opts,tracking:'{'}).state==='invalid');
await check('Profil incompatible',()=>planProposal({...opts,data:{...data,settings:[{id:'profile',value:{rest:60,max:180}}]}}).state==='invalid');
await check('Douleur : repos, aucune phase',()=>{const x=planProposal({...opts,rawState:state({'2026-12-02':{fatigue:2,sleep:'normal',pain:true}})});return x.state==='rest_proposed'&&!x.plan;});
await check('Préparation asynchrone sans écriture',async()=>{const x=await prepare(store,{now,read:async()=>data});return x.report.version===VERSION&&x.report.admissibles===1&&x.report.requetesRoutage===0&&x.report.auditAltitude&&x.report.ecrituresFIT===0;});
await check('Volume incompatible : pas de projection',async()=>{const x=await prepare(store,{now,read:async()=>data});return x.report.diagnosticPrescription.etat==='provisional'&&!x.report.strategie.fcPrescrite&&!x.report.strategie.phases.length&&x.report.propositionPhases.length===3;});
await check('Lecture FIT indisponible : diagnostic',async()=>{const x=await prepare(store,{now,read:async()=>{throw Error('DB');}});return x.report.diagnosticPrescription.etat==='missing'&&!x.report.strategie.phases.length;});
await check('Concurrence détectée',async()=>{let changed=false;try{await prepare({getItem:k=>k===COACH&&changed?null:store.getItem(k)},{now,read:async()=>{changed=true;return data;}});return false;}catch{return true;}});
await check('Pas de coordonnées dans le bilan',async()=>{const x=await prepare(store,{now,read:async()=>data});return !/"(lat|lon|pts|path|point|instructions|instruction)"/.test(JSON.stringify(x.report))&&!x.report.validationNavigation&&!x.report.validationPrescription;});
const reussis=details.filter(x=>x.ok).length;return {...old,version:VERSION,tests:details.length,reussis,echecs:details.length-reussis,details};}
