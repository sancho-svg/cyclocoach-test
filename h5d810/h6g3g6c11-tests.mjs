import {tests as previous,browserSmoke} from './h6g3g6c-tests.mjs';
import {createSession,contextMatches,planRound,bestEntry,resizeFactor,cleanVias,searchBatch,searchReport} from './h6g3g6c11-search.mjs';
import {requestUrl} from './h6g3g6c11-routes.mjs';
import {manualPoint} from './h6g3e2-location.mjs';
import {offset,distance} from './h6g3g1-routes.mjs';
import {speedModel} from './h6g3g2-profile.mjs';
export {browserSmoke};
const now=Date.now(),p=manualPoint(48,0,now),t={minKm:29,maxKm:37,minD:0,maxD:330,minutes:90,speed:22},m=speedModel([],{now,reference:22});
function fixture(points,label='Test'){const pts=[{...points[0],ele:100}];for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],n=Math.max(1,Math.ceil(distance(a,b)/500));for(let j=1;j<=n;j++)pts.push({lat:a.lat+(b.lat-a.lat)*j/n,lon:a.lon+(b.lon-a.lon)*j/n,ele:100});}return {label,pts,km:pts.slice(1).reduce((s,b,i)=>s+distance(pts[i],b),0)/1000,climb:20};}
const square=()=>fixture([p,offset(p,0,8000),offset(p,45,11313),offset(p,90,8000),p]);
function mocked(session){return {session,model:m,start:now,now:()=>now,pause:async()=>{},fetcher:async url=>{const points=new URL(url).searchParams.get('lonlats').split('|').map(x=>{const [lon,lat]=x.split(',').map(Number);return {lat,lon};});const r=fixture(points);return {ok:true,json:async()=>({type:'FeatureCollection',features:[{geometry:{type:'LineString',coordinates:r.pts.map(x=>[x.lon,x.lat,100])},properties:{'track-length':r.km*1000,'filtered ascend':20}}]})};}};}
export async function tests(){const old=await previous(),details=[...old.details];const check=async(nom,fn)=>{try{if(!await fn())throw Error('Résultat inattendu');details.push({nom,ok:true});}catch(e){details.push({nom,ok:false,erreur:e.message});}};
await check('Lot initial : trois essais distincts à trois ou quatre points intermédiaires',()=>{const c=planRound(createSession(p,t,now),p,t,m,now,now);return c.length===3&&new Set(c.map(x=>JSON.stringify(x.points))).size===3&&c.every(x=>[5,6].includes(x.points.length)&&distance(x.points[0],x.points.at(-1))===0);});
await check('API : cinq ou six coordonnées ; départ et arrivée identiques',()=>{const c=planRound(createSession(p,t,now),p,t,m,now,now);return c.every(x=>new URL(requestUrl(x)).searchParams.get('lonlats').split('|').length===x.points.length);});
await check('GPS actualisé dans 30 m conserve la recherche, départ éloigné refusé',()=>{const s=createSession(p,t,now);return contextMatches(s,{...p,...offset(p,90,15)},t)&&!contextMatches(s,{...p,...offset(p,90,31)},t);});
await check('Changement de cible invalide la mémoire de recherche',()=>!contextMatches(createSession(p,t,now),p,{...t,minKm:30}));
await check('Dimension réduite pour une boucle trop longue, bornée',()=>resizeFactor({km:40,dureeMinutes:112},t)<1&&resizeFactor({km:200,dureeMinutes:600},t)===.72);
await check('Meilleur tracé conservé : sans répétitions devant aller-retour',()=>{const a=square(),b=fixture([p,offset(p,0,8000),p],'Aller-retour');return bestEntry([{route:b},{route:a}],m,t,now).route===a;});
await check('Points de passage sur un tracé simple, ordre et quantité conservés',()=>[3,4].every(n=>cleanVias(square(),n)?.length===n));
await check('Corridors répétés écartés pour un aller-retour intégral',()=>cleanVias(fixture([p,offset(p,0,8000),p]),3)===null);
await check('Trois lots successifs, neuf requêtes maximum, adaptation documentée',async()=>{const s=createSession(p,t,now);let second;for(let i=1;i<=3;i++){const r=await searchBatch(p,t,i,mocked(s));if(i===2)second=r;};return s.rounds.length===3&&s.entries.length===9&&second.cands.some(c=>c.seed!==null&&c.strategy!=='exploration_geometrique')&&s.rounds.reduce((n,r)=>n+r.requests,0)===9;});
await check('Lot hors ordre et quatrième lot refusés sans requête',async()=>{const s=createSession(p,t,now);let n=0;try{await searchBatch(p,t,2,{...mocked(s),fetcher:async()=>{n++;}});return false;}catch{}s.rounds=[{},{},{}];try{planRound(s,p,t,m,now,now);return false;}catch{return n===0;}});
await check('HTTP 429 : arrêt sans relance, lot compté',async()=>{const s=createSession(p,t,now);let n=0;const r=await searchBatch(p,t,1,{...mocked(s),fetcher:async()=>{n++;return {ok:false,status:429};}});return n===1&&r.requests===1&&s.rounds.length===1;});
await check('Rapport cumulatif sans coordonnées ni écritures, filtre strict intact',async()=>{const s=createSession(p,t,now),r=await searchBatch(p,t,1,mocked(s)),j=searchReport(r,m,t,now,s);return j.cumul.recus===3&&j.cumul.requetes===3&&j.ecrituresStockage===0&&!/"(lat|lon|pts|points|path|origin)"/.test(JSON.stringify(j))&&j.parcours.every(x=>!x.admissible||(x.geometrie.metresNonExemptes===0&&x.cibles==='conforme'));});
const reussis=details.filter(x=>x.ok).length;return {...old,version:'H6-G3G6.C1.1',tests:details.length,reussis,echecs:details.length-reussis,details};}
