import {tests as previous,browserSmoke} from './h6g3g6c12-tests.mjs';
import {writer,encode,decode,KEY} from './h6g3g6c13-store.mjs';
import {createSession,searchBatch,planRound} from './h6g3g6c13-search.mjs';
import {repairBatch,planRepair} from './h6g3g6c13-repair.mjs';
import {manualPoint,activePoint} from './h6g3e2-location.mjs';
import {speedModel} from './h6g3g2-profile.mjs';
import {distance} from './h6g3g1-routes.mjs';
import {classify} from './h6g3g6c-search.mjs';
export {browserSmoke};
const now=Date.now(),point=manualPoint(48,0,now),t={minKm:29,maxKm:37,minD:155,maxD:330,minutes:90,speed:22},model=speedModel([],{now,reference:22}),start=new Date(now).toISOString();
function memory(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
function mock(){let calls=0;return {calls:()=>calls,fetcher:async url=>{calls++;const pp=new URL(url).searchParams.get('lonlats').split('|').map(x=>{const [lon,lat]=x.split(',').map(Number);return {lat,lon};});const pts=[pp[0]];for(let i=1;i<pp.length;i++){const a=pp[i-1],b=pp[i],n=Math.ceil(distance(a,b)/100);for(let j=1;j<=n;j++)pts.push({lat:a.lat+(b.lat-a.lat)*j/n,lon:a.lon+(b.lon-a.lon)*j/n});}const meters=pts.slice(1).reduce((s,b,i)=>s+distance(pts[i],b),0);return {ok:true,json:async()=>({type:'FeatureCollection',features:[{geometry:{type:'LineString',coordinates:pts.map(p=>[p.lon,p.lat,100])},properties:{'track-length':meters,'filtered ascend':200}}]})};}};}
const state=(session,pending=null)=>({session,point,model,start,pending});
async function round(s,checkpoint=()=>{},f=mock()){return searchBatch(point,t,s.rounds.length+1,{session:s,model,start:now,fetcher:f.fetcher,pause:async()=>{},now:()=>now,checkpoint});}
const throws=f=>{try{f();return false;}catch{return true;}};
export async function tests(){const old=await previous(),details=[...old.details];const check=async(nom,fn)=>{try{if(!await fn())throw Error('Résultat inattendu');details.push({nom,ok:true});}catch(e){details.push({nom,ok:false,erreur:e.message});}};
const s=createSession(point,t,now);await round(s);const raw=encode(state(s));
await check('Stockage dédié : aucune autre clé modifiée',()=>{const a=memory();a.setItem('FIT','intact');const w=writer(a);w.save(state(s));return a.getItem('FIT')==='intact'&&!!a.getItem(KEY);});
await check('Restauration du lot sans réseau',()=>{const x=decode(raw);return x.session.rounds.length===1&&x.session.entries.length===3&&x.session.rounds[0].requests===3;});
await check('Géométries exactes restaurées',()=>JSON.stringify(decode(raw).session.entries.map(e=>e.route.pts))===JSON.stringify(s.entries.map(e=>e.route.pts)));
await check('Filtre strict recalculé après restauration',()=>decode(raw).session.entries.every((e,i)=>classify(e.route,model,t,now).admissible===classify(s.entries[i].route,model,t,now).admissible));
await check('Modèle de vitesse agrégé et heure préservés',()=>{const x=decode(raw);return JSON.stringify(x.model)===JSON.stringify(model)&&x.start===start;});
await check('Format incompatible refusé',()=>throws(()=>decode(raw.replace('"version":1','"version":2'))));
await check('Coordonnées hors limites refusées',()=>{const x=JSON.parse(raw);x.session.rounds[0].entries[0].route.pts[0].lat=91;return throws(()=>decode(JSON.stringify(x)));});
await check('Compte de requêtes invalide refusé',()=>{const x=JSON.parse(raw);x.session.rounds[0].requests=4;return throws(()=>decode(JSON.stringify(x)));});
await check('GPS ancien conservé mais non utilisable pour routage',()=>{const x=decode(encode({...state(s),point:{...point,source:'gps',accuracy:15,timestamp:now-600000}}));return throws(()=>activePoint(x.point,now));});
await check('Conflit entre deux onglets : écriture obsolète refusée',()=>{const a=memory(),w=writer(a),z=writer(a);w.save(state(s));return throws(()=>z.save(state(s)))&&!!a.getItem(KEY);});
await check('Effacement limité à la recherche',()=>{const a=memory(),w=writer(a);a.setItem('FIT','intact');w.save(state(s));w.erase();return a.getItem(KEY)===null&&a.getItem('FIT')==='intact';});
await check('Échec du stockage avant réseau : zéro requête',async()=>{const q=createSession(point,t,now),f=mock();try{await round(q,()=>{throw Error('quota');},f);return false;}catch{return f.calls()===0;}});
await check('Réservation avant envoi et sauvegarde après réception',async()=>{const q=createSession(point,t,now),f=mock(),snap=[];await round(q,r=>snap.push([r.requests,r.entries.length,f.calls()]),f);return snap.some(([n,k,c])=>n===1&&k===0&&c===0)&&snap.some(([n,k,c])=>n===1&&k===1&&c===1)&&f.calls()===3;});
await check('Lot interrompu : résultat partiel et lot consommé',async()=>{const q=createSession(point,t,now),a=memory(),w=writer(a),f=mock();try{await round(q,r=>{w.save(state(q,r));if(r.requests===2&&r.entries.length===1)throw Error('interruption');},f);}catch{}const x=writer(a).read();return x.interrupted&&x.session.rounds.length===1&&x.session.entries.length===1&&x.session.rounds[0].requests===2&&f.calls()===1;});
await check('Trois lots restaurés : quatrième lot refusé',async()=>{const q=decode(raw).session;await round(q);await round(q);const x=decode(encode(state(q)));return x.session.rounds.length===3&&x.session.entries.length===9&&throws(()=>planRound(x.session,point,t,model,now,now));});
await check('Correction interrompue : série consommée, aucune nouvelle correction',()=>{const q=decode(raw).session;for(let i=2;i<=3;i++)q.rounds.push({...q.rounds[0],batch:i});const c=q.rounds[0].cands[0];const pending={repair:true,batch:'correction',seed:null,cands:[c],entries:[],routes:[],errors:[],requests:1};const x=decode(encode(state(q,pending)));return x.interrupted&&x.session.repairStarted&&x.session.repair.requests===1&&throws(()=>planRepair(x.session,point,t,model,now,now));});
const reussis=details.filter(x=>x.ok).length;return {...old,version:'H6-G3G6.C1.3',tests:details.length,reussis,echecs:details.length-reussis,details};}
