import {tests as previous} from './h6g3g6c15-tests.mjs';
import {prepare,selectCandidate,strategy,traceModel,VERSION} from './h6g3g6c16-coach.mjs';
import {offset,distance} from './h6g3g1-routes.mjs';
import {profile,speedModel} from './h6g3g2-profile.mjs';
import {encode,KEY} from './h6g3g6c13-store.mjs';
import {manualPoint} from './h6g3e2-location.mjs';
import {TRACK,localDay,readPlan} from './h6g3g53e-phases.mjs';
const o={lat:48,lon:0},now=Date.parse('2026-12-02T10:00:00'),point=manualPoint(o.lat,o.lon,now),t={minKm:5,maxKm:9,minD:155,maxD:330,minutes:24,speed:22},model=speedModel([],{now,reference:22});
function make(stem=98.78){const a=offset(o,0,stem),b=offset(a,90,1200),c=offset(b,0,1000),d=offset(c,270,2400),e=offset(d,180,1000);const pts=[o,a,b,c,d,e,a,o].map(p=>({...p,ele:100}));return {label:'Synthétique',pts,km:pts.slice(1).reduce((s,p,i)=>s+distance(pts[i],p),0)/1000,climb:182};}
const r=make(),p=profile(r,model,t,now),day=localDay(now),plan={type:'cadence',A:{minutes:24,blocks:[{name:'Échauffement',minutes:8,hr:[108,125],instruction:'Souple'},{name:'Travail',minutes:8,hr:[125,140],instruction:'Régulier'},{name:'Retour au calme',minutes:8,hr:[108,125],instruction:'Souple'}]},cadence:['0 %','1–2 %','3–4 %','5–6 %','7–8 %','9–10 %','11 % et +'].map(slope=>({slope,easy:85,target:[89,91],hard:95}))};
const track=JSON.stringify({version:2,kind:'H6-G3A-tracking',items:[{day,created:new Date(now).toISOString(),cancelled:false,rideId:null,origin:'native',plan,revisions:[],departure:null}]});
function raw(route=r){const c={label:route.label,points:[route.pts[0],route.pts[1],route.pts[2],route.pts[3],route.pts[0]]};return encode({session:{origin:point,target:t,rounds:[{batch:1,cands:[c,{...c,label:'Autre 1'},{...c,label:'Autre 2'}],entries:[{route,candidate:c}],requests:1,errors:[]}],repairStarted:false},point,model,start:new Date(now).toISOString()});}
const store=(data=raw(),tr=track)=>({getItem:k=>k===KEY?data:k===TRACK?tr:null,setItem(){throw Error('Écriture');},removeItem(){throw Error('Effacement');}}),throws=f=>{try{f();return false;}catch{return true;}};
export async function tests(){const old=await previous(),details=[...old.details],check=(nom,fn)=>{try{if(!fn())throw Error('Résultat inattendu');details.push({nom,ok:true});}catch(e){details.push({nom,ok:false,erreur:e.message});}};
check('Sélection du candidat admis uniquement',()=>selectCandidate([{route:{...r,climb:0}},{route:r}],model,t,now).length===1);
check('Aucun candidat : pas de stratégie ni carte',()=>{const x=prepare(store(raw({...r,climb:0})));return x.report.admissibles===0&&x.report.selection===null&&x.view===null;});
check('Sélection stable en cas d’égalité',()=>selectCandidate([{route:r},{route:{...r,label:'Autre'}}],model,t,now)[0].i===0);
check('Lecture locale, sans écritures ni routage',()=>{const x=prepare(store());return x.report.admissibles===1&&x.report.requetesRoutage===0&&x.report.ecrituresRecherche===0&&x.report.ecrituresFIT===0&&x.report.ecrituresSuivi===0;});
check('Prescription versionnée : FC et cadence préservées',()=>{const x=prepare(store()).report.strategie;return x.etat==='saved'&&x.fcPrescrite&&x.cadence.every(c=>c.cible==='89–91')&&x.phases[0].fc[0]===108;});
check('Pas de prescription : aucune FC inventée',()=>{const x=prepare(store(raw(),null)).report.strategie;return x.etat==='absent'&&!x.fcPrescrite&&!x.phases.length&&x.cadence[0].cible==='93–96';});
check('Prescription invalide non substituée',()=>{const x=prepare(store(raw(),'{')).report.strategie;return x.etat==='invalid'&&!x.fcPrescrite&&!x.phases.length;});
check('Date différente : pas de prescription empruntée',()=>readPlan(track,'2026-12-03').state==='absent');
check('Durée prescrite inchangée et écart affiché',()=>{const x=strategy(p,readPlan(track,day),{...t,minutes:90});return x.dureePrescrite===24&&x.dureePrescriptionIdentique===false&&x.phases.reduce((n,a)=>n+a.minutes,0)===24;});
check('Profil et trace présents, aucune altitude inventée',()=>{const x=prepare(store());return x.view.p.segments.length>0&&x.report.profil.couverturePentes<1&&x.view.trace.segments.length===x.view.p.segments.length;});
check('Trace à échelle locale finie',()=>traceModel(p).segments.every(s=>s.points.every(([x,y])=>Number.isFinite(x)&&Number.isFinite(y)&&x>=9.99&&x<=310.01&&y>=19.99&&y<=230.01)));
check('Diagnostic sans coordonnées ni instructions libres',()=>!(/"(lat|lon|pts|path|point|instructions|instruction)"/.test(JSON.stringify(prepare(store()).report))));
check('Aucune validation navigation ou nécessité',()=>{const x=prepare(store()).report;return !x.validationNavigation&&!x.necessiteRoutiereProuvee&&!x.identiteRoutiereProuvee&&!x.strategie.validationPrescription;});
check('Sauvegarde manquante ou corrompue refusée',()=>throws(()=>prepare(store(null)))&&throws(()=>prepare(store('{'))));
check('Modification concurrente de la recherche refusée',()=>{let n=0;return throws(()=>prepare({getItem:k=>k===KEY?(++n===1?raw():null):null}));});
check('Modification concurrente du suivi refusée',()=>{let n=0;return throws(()=>prepare({getItem:k=>k===KEY?raw():(++n===1?track:null)}));});
const reussis=details.filter(x=>x.ok).length;return {...old,version:VERSION,tests:details.length,reussis,echecs:details.length-reussis,details};}
