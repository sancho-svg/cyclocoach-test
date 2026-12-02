import {tests as previous,browserSmoke} from './h6g3g6b1-tests.mjs';
import {newCandidates,geometryGate,classify,searchBatch,searchReport} from './h6g3g6c-search.mjs';
import {manualPoint} from './h6g3e2-location.mjs';
import {distance} from './h6g3g1-routes.mjs';
import {speedModel} from './h6g3g2-profile.mjs';
export {browserSmoke};
const now=Date.now(),p=manualPoint(48,0,now),t={minKm:5,maxKm:10,minD:0,maxD:100,minutes:20,speed:22},m=speedModel([],{now,reference:22});
const pt=(x,y)=>({lat:48+y/111194.9266,lon:x/(111194.9266*Math.cos(48*Math.PI/180)),ele:100});
function route(...pairs){const pts=pairs.map(([x,y])=>pt(x,y)),km=pts.slice(1).reduce((s,b,i)=>s+distance(pts[i],b),0)/1000;return {label:'Test',pts,km,climb:20};}
const square=()=>route([0,0],[1500,0],[1500,1500],[0,1500],[0,0]);
export async function tests(){const old=await previous(),details=[...old.details];const check=async(nom,fn)=>{try{if(!await fn())throw Error('Résultat inattendu');details.push({nom,ok:true});}catch(e){details.push({nom,ok:false,erreur:e.message});}};
await check('Trois nouveaux essais par lot, départ et arrivée identiques',()=>[1,2,3].every(b=>{const c=newCandidates(p,t,b,now);return c.length===3&&c.every(x=>x.points.length===4&&distance(x.points[0],x.points[3])===0);}));
await check('Neuf géométries intermédiaires distinctes sur trois lots',()=>new Set([1,2,3].flatMap(b=>newCandidates(p,t,b,now).map(x=>JSON.stringify(x.points)))).size===9);
await check('Lot invalide refusé avant réseau',()=>{try{newCandidates(p,t,4,now);return false;}catch{return true;}});
await check('Boucle simple admise géométriquement',()=>geometryGate(square()).admissible);
await check('Aller-retour intermédiaire refusé',()=>!geometryGate(route([0,0],[1500,0],[1500,400],[1500,0],[1500,1500],[0,1500],[0,0])).admissible);
await check('Aller-retour intégral et raccord trop long refusés',()=>!geometryGate(route([0,0],[2000,0],[0,0])).admissible&&!geometryGate(route([0,0],[1200,0],[1200,1500],[2700,1500],[2700,0],[1200,0],[0,0])).admissible);
await check('Fermeture de plus de huit mètres refusée',()=>!geometryGate(route([0,0],[1500,0],[1500,1500],[0,1500],[0,12])).admissible);
await check('Court raccord potentiel jamais déclaré indispensable',()=>{const a=geometryGate(route([0,0],[100,0],[100,1500],[1600,1500],[1600,0],[100,0],[0,0]));return a.raccordStatut==='raccord_potentiel'&&!a.necessiteProuvee&&a.metresNonExemptes<5;});
await check('Aucune tolérance automatique pour résidu de frontière',()=>{const a=geometryGate(route([0,0],[103,0],[103,1500],[1603,1500],[1603,0],[103,0],[0,0]));return a.statut!=='frontiere_a_verifier'||!a.admissible;});
await check('Cibles sportives obligatoires, même sans répétition',()=>!classify(square(),m,{...t,minKm:8},now).admissible);
await check('Diagnostic invalide non admissible',()=>!classify({label:'Invalide'},m,t,now).admissible);
await check('Analyse et diagnostic sans mutation ni coordonnées',()=>{const r=square(),before=JSON.stringify(r),s=searchReport({batch:1,requests:1,routes:[r],errors:[]},m,t,now);return before===JSON.stringify(r)&&! /"(lat|lon|pts|points|path)"/.test(JSON.stringify(s))&&s.ecrituresStockage===0;});
await check('Maximum trois requêtes, erreurs non relancées',async()=>{let n=0;const r=await searchBatch(p,t,1,{now:()=>now,pause:async()=>{},fetcher:async()=>{n++;return {ok:false,status:404};}});return n===3&&r.requests===3&&r.routes.length===0;});
await check('Arrêt immédiat sur HTTP 429',async()=>{let n=0;const r=await searchBatch(p,t,1,{now:()=>now,pause:async()=>{},fetcher:async()=>{n++;return {ok:false,status:429};}});return n===1&&r.errors.length===1;});
await check('Signal annulé avant appel : zéro réseau',async()=>{const c=new AbortController();c.abort();let n=0;const r=await searchBatch(p,t,1,{now:()=>now,signal:c.signal,fetcher:async()=>{n++;}});return n===0&&r.requests===0;});
await check('Réponse routée valide conservée, aucun tracé inventé',async()=>{let n=0;const cs=newCandidates(p,t,1,now);const r=await searchBatch(p,t,1,{now:()=>now,pause:async()=>{},fetcher:async()=>{const c=cs[n++],pts=c.points,metres=pts.slice(1).reduce((s,b,i)=>s+distance(pts[i],b),0);return {ok:true,json:async()=>({type:'FeatureCollection',features:[{geometry:{type:'LineString',coordinates:pts.map(x=>[x.lon,x.lat,100])},properties:{'track-length':metres,'filtered ascend':20}}]})};}});return n===3&&r.routes.length===3&&r.errors.length===0;});
await check('Une boucle géométrique conforme aux cibles est admise',()=>classify(square(),m,{...t,minutes:24},now).admissible===true);
const reussis=details.filter(x=>x.ok).length;return {...old,version:'H6-G3G6.C1',tests:details.length,reussis,echecs:details.length-reussis,details};}
