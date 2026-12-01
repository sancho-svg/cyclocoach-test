import {freshCanvas,mapLifecycle,mapData,selectSegment,nearestWeather,safeMapSummary,towards,tileURL} from './h6g3g511-map.mjs';
import {tests as prior} from './h6g3g4-tests.mjs';
const a={lat:49,lon:0,ele:100},b={lat:49.01,lon:0,ele:110},c={lat:49.01,lon:.01,ele:110};
const segment=(a,b,k,grade,band)=>({a,b,path:[a,b],kmStart:k,kmEnd:k+1,grade,band,start:k*60000,end:(k+1)*60000});
const p={segments:[segment(a,b,0,1,2),segment(b,c,1,0,1),segment(c,a,2,null,8)]};
const w={details:[{a,b,km:1,start:0,end:60000,wind:{type:'face'},weather:{wind_speed_10m:10,wind_direction_10m:0,wind_gusts_10m:20}}]};
export async function tests(){const details=[];const check=async(nom,fn)=>{try{if(!await fn())throw Error('résultat inattendu');details.push({nom,ok:true});}catch(e){details.push({nom,ok:false,erreur:e.message});}};const reject=fn=>{try{fn();return false;}catch{return true;}};const d=mapData(p,w);
await check('Distance conservée',()=>d.km===3&&d.segments.length===3);
await check('Pente connue et cadence cohérente',()=>d.segments[0].band===2&&d.segments[0].cadence==='93–96');
await check('Pente inconnue en gris, aucune cadence inventée',()=>d.segments[2].color==='#9ca3af'&&d.segments[2].cadence===null);
await check('Pas de modification du profil',()=>!('color' in p.segments[0]));
await check('Géométrie originale des virages conservée',()=>d.segments[0].path[0]===a&&d.segments[0].path[1]===b);
await check('Flèche cycliste orientée nord',()=>Math.abs(d.arrows[0].cap)<.01);
await check('Vent venant du nord fléché vers le sud',()=>d.winds[0].cap===180);
await check('Vent venant du sud fléché vers le nord',()=>towards(180)===0);
await check('Origine 360 et angle invalide',()=>towards(360)===180&&towards(null)===null&&towards(-1)===null);
await check('Aucune météo inventée',()=>mapData(p).winds.length===0);
await check('Vent incomplet non fléché',()=>mapData(p,{details:[{...w.details[0],wind:null}]}).winds.length===0);
await check('Sélection de portion par kilomètre',()=>selectSegment(d,1.5)===d.segments[1]);
await check('Sélection hors limites bornée',()=>selectSegment(d,-1)===d.segments[0]&&selectSegment(d,100)===d.segments[2]);
await check('Météo associée à la bonne heure',()=>nearestWeather(w,d.segments[0])===w.details[0]&&nearestWeather(w,d.segments[1])===null);
await check('Profil vide ou coordonnée invalide refusés',()=>reject(()=>mapData({segments:[]}))&&reject(()=>mapData({segments:[segment({...a,lat:999},b,0,1,2)]})));
await check('Diagnostic sans géométrie',()=>{const s=JSON.stringify(safeMapSummary(d));return !/"lat"|"lon"|"path"|"point"/.test(s)&&safeMapSummary(d).flechesVent===1;});
await check('URL officielle des tuiles',()=>tileURL==='https://tile.openstreetmap.org/{z}/{x}/{y}.png');
await check('28 contrôles G4 et précédents conservés',async()=>{const x=await prior();return x.reussis===28&&x.echecs===0;});
// Fake DOM/Leaflet boundary: exercises lifecycle and failure rollback, not rendering.
function fakeHost(){const host={node:null,ownerDocument:{createElement(){return {className:'',parentNode:null,setAttribute(){},replaceWith(n){if(this.parentNode!==host)throw Error('Detached');this.parentNode=null;n.parentNode=host;host.node=n;}};}},querySelector(){return this.node;}};host.node=host.ownerDocument.createElement('div');host.node.className='map-canvas';host.node.parentNode=host;return host;}
const h=fakeHost();let removes=0;const L={map(node){if(node.initialized)throw Error('Map container is already initialized.');node.initialized=true;return {remove(){removes++;node.initialized=false;}};}};
await check('Conteneur neuf, même après initialisation orpheline',()=>{h.node.initialized=true;const old=h.node;return freshCanvas(h)!==old&&!h.node.initialized&&old.parentNode===null;});
await check('Ouverture et fermeture successives sans double initialisation',()=>{const first=mapLifecycle(h,L,()=>{});first.create();const one=first.canvas;first.destroy();const second=mapLifecycle(h,L,()=>{});second.create();const ok=second.canvas!==one&&!!second.map;second.destroy();return ok&&removes===2;});
await check('Destruction idempotente',()=>{const life=mapLifecycle(h,L,()=>{});life.create();const before=removes;life.destroy();life.destroy();return removes===before+1;});
await check('Échec de création partielle : conteneur remplacé',()=>{const life=mapLifecycle(h,{map(node){node.initialized=true;throw Error('première erreur');}},()=>{});const fail=reject(()=>life.create());life.destroy();return fail&&!h.node.initialized&&h.node!==life.canvas;});
await check('Nettoyage après erreur de couche',()=>{let clean=0;const life=mapLifecycle(h,L,()=>{});life.create();life.onCleanup(()=>clean++);life.onCleanup(()=>{throw Error('couche');});life.destroy();return clean===1&&!h.node.initialized;});
await check('Événement tardif ignoré après fermeture',()=>{let n=0;const life=mapLifecycle(h,L,()=>n++);life.create();life.status('actif');life.destroy();life.status('tardif');return n===1;});
await check('Échec de remove sans conteneur bloqué',()=>{const life=mapLifecycle(h,{map(node){node.initialized=true;return {remove(){throw Error('remove');}};}},()=>{});life.create();life.destroy();return !h.node.initialized&&h.node!==life.canvas;});
await check('Deuxième création du même cycle refusée',()=>{const life=mapLifecycle(h,L,()=>{});life.create();const ok=reject(()=>life.create());life.destroy();return ok;});
const reussis=details.filter(x=>x.ok).length;return {version:'H6-G3G5.1.1',tests:details.length,reussis,echecs:details.length-reussis,details,ecrituresFIT:0,ecrituresSuivi:0,ecrituresStockage:0};}
