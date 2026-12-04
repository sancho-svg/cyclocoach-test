import {createGPSObserver} from './h6g3g6c732-gps.mjs';
import {matcherForGPX} from './h6g3g6c75-observe.mjs';
// Deux repères relevés à l'arrêt, uniquement en mémoire. Aucun historique, réseau ou stockage.
export const LIMITS=Object.freeze({minLength:50,maxLength:250,maxAccuracy:10,maxSpread:10,minSamples:3,minSpan:2000,maxAge:3000,timeout:30000});
const rad=Math.PI/180,R=6371000,wrap=x=>((x+180)%360+360)%360-180;
export function metres(a,b){return Math.hypot((b.lat-a.lat)*rad*R,wrap(b.lon-a.lon)*rad*R*Math.cos((a.lat+b.lat)/2*rad));}
export function stablePoint(fixes,now){
 const L=LIMITS;if(fixes.length<L.minSamples||!Number.isFinite(now))return null;
 const f=fixes.slice(-64);if(f.some((p,i)=>!Number.isFinite(p.latitude)||Math.abs(p.latitude)>80||!Number.isFinite(p.longitude)||Math.abs(p.longitude)>180||!Number.isFinite(p.accuracy)||p.accuracy<=0||p.accuracy>L.maxAccuracy||!Number.isFinite(p.timestamp)||p.timestamp>now||(i&&p.timestamp<=f[i-1].timestamp)))return null;
 if(now-f.at(-1).timestamp>=L.maxAge||f.at(-1).timestamp-f[0].timestamp<L.minSpan||f.at(-1).timestamp-f[0].timestamp>10000)return null;
 const pts=f.map(p=>({lat:p.latitude,lon:p.longitude}));if(pts.some(a=>pts.some(b=>metres(a,b)>L.maxSpread)))return null;
 return {lat:pts.reduce((a,p)=>a+p.lat,0)/pts.length,lon:wrap(pts[0].lon+pts.reduce((a,p)=>a+wrap(p.lon-pts[0].lon),0)/pts.length)};
}
export function buildTrace(a,b){
 if(!a||!b||[a,b].some(p=>!Number.isFinite(p.lat)||Math.abs(p.lat)>80||!Number.isFinite(p.lon)||Math.abs(p.lon)>180))throw Error('Repères invalides.');
 const item={type:'trace',name:'ESSAI TEMPORAIRE C76 — géométrie uniquement',segments:[[{lat:a.lat,lon:a.lon,ele:null},{lat:b.lat,lon:b.lon,ele:null}]]};
 const length=matcherForGPX(item).total;if(length<LIMITS.minLength||length>LIMITS.maxLength)throw Error('Distance hors plage 50–250 m. Reprends le point B.');return {item,length};
}
export function createLocalTrace({geo,now=()=>Date.now(),visible=()=>true,secure=true,publish=()=>{},onTrace=()=>{}}={}){
 let a=null,length=null,phase=null,fixes=[],startTime=0,prev=null,message='Prêt. Choisis un espace rectiligne sûr.',accuracy=null;
 const state=()=>({phase,hasA:!!a,ready:length!==null,length,samples:fixes.length,accuracy,message});
 const emit=()=>publish(state());
 function cancel(reason='Relevé arrêté. Aucun nouveau repère conservé.') {phase=null;fixes=[];prev=null;accuracy=null;message=reason;if(observer.state().active)observer.stop();else emit();}
 function complete(p){const which=phase;phase=null;fixes=[];prev=null;accuracy=null;
  if(which==='A'){a=p;message='Point A relevé. GPS arrêté. Marche jusqu’au point B, puis arrête-toi.';}
  else{try{const result=buildTrace(a,p);length=result.length;a=null;message='Tracé temporaire prêt. GPS arrêté. Tu peux lancer une observation indépendante.';onTrace(result.item);}catch(e){message=e.message;}}
  observer.stop();
 }
 function update(s){
  if(!phase){emit();return;}
  if(!s.active){phase=null;fixes=[];prev=null;accuracy=null;message=s.status;emit();return;}
  if(now()-startTime>=LIMITS.timeout){cancel('Relevé non confirmé en 30 s. Réessaie immobile, à ciel ouvert.');return;}
  const bad=prev&&(s.rejected>prev.rejected||s.errors>prev.errors||s.stale>prev.stale),fresh=prev&&s.accepted>prev.accepted;prev={accepted:s.accepted,rejected:s.rejected,errors:s.errors,stale:s.stale};
  if(bad||!s.fix||now()-s.fix.timestamp>=LIMITS.maxAge||s.fix.timestamp>now()||s.fix.accuracy>LIMITS.maxAccuracy){fixes=[];accuracy=null;}
  else if(fresh){accuracy=s.fix.accuracy;fixes.push({...s.fix});fixes=fixes.filter(f=>s.fix.timestamp-f.timestamp<=5000).slice(-64);const p=stablePoint(fixes,now());if(p){complete(p);return;}}
  message='Relevé du point '+phase+' : reste immobile. Recherche de positions cohérentes.';emit();
 }
 const observer=createGPSObserver({geo,now,visible,secure,publish:update});
 function capture(which){if(phase||length!==null||!visible()||!['A','B'].includes(which)||(which==='A'&&a)||(which==='B'&&!a))return false;
  phase=which;fixes=[];accuracy=null;prev={accepted:0,rejected:0,errors:0,stale:0};startTime=now();const ok=observer.start();return ok||(!phase&&(which==='A'?!!a:length!==null));}
 function clear(){cancel('Tracé et repères temporaires effacés.');a=null;length=null;onTrace(null);emit();}
 return {capture,cancel,clear,tick:()=>observer.tick(),state};
}
