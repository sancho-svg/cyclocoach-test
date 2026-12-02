import {tests as oldTests} from './h6g3g6c17-tests.mjs';
import {adapt,altitudeSensitivity,normalizeCadence,guidance,prepare,VERSION} from './h6g3g6c18-adaptation.mjs';
import {offset} from './h6g3g1-routes.mjs';
import {encode,KEY} from './h6g3g6c13-store.mjs';
import {manualPoint} from './h6g3e2-location.mjs';
import {speedModel} from './h6g3g2-profile.mjs';
import {COACH} from './h6g3g6c17-audit.mjs';
const near=(a,b)=>Math.abs(a-b)<1e-6,o={lat:48,lon:0},at=(m,ele)=>({...offset(o,90,m),ele});
function profile(m=93.20623868862705){const start=Date.parse('2026-12-03T10:00:00'),a=at(0,100),b=at(100,110),c=at(200,105),d=at(300,120),e=at(400,130);const pts=[a,b,c,d,e];return {seconds:m*60,segments:[1,2,8,0].map((band,i)=>({a:pts[i],b:pts[i+1],band,path:pts.slice(i,i+2),metres:100,kmStart:i/10,kmEnd:(i+1)/10,start:start+i*m*15000,end:start+(i+1)*m*15000}))};}
const s={etat:'provisional',type:'cadence',dureePrescrite:90,phases:[{nom:'Échauffement',minutes:18,fc:[102,119]},{nom:'Travail principal',minutes:54,fc:[125,137]},{nom:'Retour au calme',minutes:18,fc:[96,114]}]},ok={duree:true,distance:true,deniveleRouteur:true,deniveleProfil:true},p=profile(),a=adapt(p,s,[],ok),short=adapt(profile(85),s,[],ok),alt=altitudeSensitivity(p);
export async function tests(){const old=await oldTests(),details=[...old.details];async function check(nom,f){try{if(!await f())throw Error('Résultat inattendu');details.push({nom,ok:true});}catch(e){details.push({nom,ok:false,erreur:e.message});}}
await check('Plus long : retour au calme prolongé',()=>a.etat==='provisoire_adaptee'&&near(a.phases[2].minutes,21.20623868862705));
await check('Travail principal inchangé',()=>a.phases[1].minutes===54&&a.minutesTravailAjoutees===0);
await check('Échauffement inchangé',()=>a.phases[0].minutes===18);
await check('FC identiques',()=>a.phases.every((x,i)=>JSON.stringify(x.fc)===JSON.stringify(s.phases[i].fc)));
await check('Couverture complète',()=>near(a.phases.at(-1).kmFin,.4)&&near(a.minutesHorsProjection,0)&&near(a.minutesNonCouvertes,0));
await check('Plus court : travail réduit',()=>short.etat==='provisoire_adaptee'&&short.phases[1].minutes===49&&short.minutesTravailRetirees===5);
await check('Plus court : transitions conservées',()=>short.phases[0].minutes===18&&short.phases[2].minutes===18);
await check('Durée identique',()=>adapt(profile(90),s,[],ok).phases.every((x,i)=>x.minutes===s.phases[i].minutes));
await check('Parcours trop long refusé',()=>!adapt(profile(110),s,[],ok).phases.length);
await check('Parcours trop court refusé',()=>!adapt(profile(70),s,[],ok).phases.length);
await check('Prescription confirmée non modifiée',()=>!adapt(p,{...s,etat:'confirmed'},[],ok).phases.length);
await check('Repos non adapté',()=>!adapt(p,{...s,type:'repos'},[],ok).phases.length);
await check('D+ incompatible bloque',()=>!adapt(p,s,[],{...ok,deniveleProfil:false}).phases.length);
await check('Volume non estimable bloque',()=>!adapt(p,s,[],{...ok,distance:null}).phases.length);
await check('Cadence fixe normalisée',()=>normalizeCadence('89–89')==='89'&&normalizeCadence('84-84')==='84'&&normalizeCadence('89–91')==='89–91'&&normalizeCadence(null)===null);
await check('Aucune pente terrain mesurée',()=>alt.pentesMesureesMetres===0&&alt.pentesEstimeesMetres===300&&alt.pentesInconnuesMetres===100&&alt.couverture===.75);
await check('Agrégation ne franchit pas les lacunes',()=>alt.methodes[0].denivelePositif===20&&alt.methodes[1].denivelePositif===15&&alt.methodes[2].denivelePositif===15);
await check('Aucune référence altitude validée',()=>!alt.referenceValidee&&alt.qualite==='partielle');
await check('Consignes sans cible en descente ou inconnue',()=>guidance(p,a,[{pente:'0 %',cible:'93–96'}]).flatMap(x=>x.pentes).filter(x=>['Descente','Inconnue'].includes(x.pente)).every(x=>x.cadence===null));
await check('Consignes couvrent toute la distance',()=>near(guidance(p,a,[]).flatMap(x=>x.pentes).reduce((n,x)=>n+x.km,0),.4));
await check('Pas de validation ni mutation',()=>!a.validation&&s.phases[2].minutes===18&&!JSON.stringify(a).match(/"(lat|lon|path|point)"/));
await check('Phase FC manquante bloque',()=>!adapt(p,{...s,phases:s.phases.map((x,i)=>i===2?{...x,fc:null}:x)},[],ok).phases.length);
await check('Structure différente bloque',()=>!adapt(p,{...s,phases:s.phases.map((x,i)=>i===0?{...x,nom:'Autre'}:x)},[],ok).phases.length);
await check('Préparation intégrée et stockage en lecture seule',async()=>{const now=new Date('2026-12-02T10:00:00'),a=offset(o,0,98.78),b=offset(a,90,1200),c=offset(b,0,1000),d=offset(c,270,2400),e=offset(d,180,1000),pts=[o,a,b,c,d,e,a,o].map(p=>({...p,ele:100}));const {distance}=await import('./h6g3g1-routes.mjs');const route={label:'Synthétique',pts,km:pts.slice(1).reduce((s,p,i)=>s+distance(pts[i],p),0)/1000,climb:182},candidate={label:route.label,points:[o,a,b,c,o]},target={minKm:5,maxKm:9,minD:155,maxD:330,minutes:24,speed:22},point=manualPoint(o.lat,o.lon,+now),raw=encode({session:{origin:point,target,rounds:[{batch:1,cands:[candidate,{...candidate,label:'Autre 1'},{...candidate,label:'Autre 2'}],entries:[{route,candidate}],requests:1,errors:[]}],repairStarted:false},point,model:speedModel([],{now:+now,reference:22}),start:new Date('2026-12-03T10:00:00').toISOString()});const store={getItem:k=>k===KEY?raw:k===COACH?JSON.stringify({version:1,days:{'2026-12-03':true},journal:{}}):null,setItem(){throw Error('Écriture');},removeItem(){throw Error('Effacement');}};const x=await prepare(store,{now,read:async()=>({rows:[],settings:[]})});return x.report.version===VERSION&&x.report.qualiteAltitude&&x.report.actualisation.etat==='prevision_a_recalculer'&&!x.report.adaptation.phases.length&&!x.report.validationNavigation&&x.report.requetesRoutage===0&&!/"(lat|lon|path|point)"/.test(JSON.stringify(x.report));});
const reussis=details.filter(x=>x.ok).length;return {...old,version:VERSION,tests:details.length,reussis,echecs:details.length-reussis,details};}
