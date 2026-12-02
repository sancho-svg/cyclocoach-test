import {prepare as previous,initial,advance,instruction} from './h6g3g6c19-dynamic.mjs';
import {distance} from './h6g3g1-routes.mjs';
export const VERSION='H6-G3G6.C2.1',ARROW_SIZE=54,ANCHOR=[160,205];
const finite=Number.isFinite,rad=Math.PI/180,R=6371000,eps=1e-8;
export const normalize=a=>((a%360)+360)%360;
export const shortest=(a,b)=>((b-a+540)%360)-180;
// Projection locale pour la représentation uniquement. La distance de progression reste celle du profil.
export function routeModel(v){
 const seg=v?.p?.segments,km=v?.km;if(!finite(km)||km<=0||!Array.isArray(seg)||!seg.length)return null;
 const origin=seg[0]?.path?.[0];const valid=p=>p&&finite(p.lat)&&finite(p.lon)&&Math.abs(p.lat)<=89.9&&Math.abs(p.lon)<=180;
 if(!valid(origin))return null;
 const project=p=>[R*rad*(((p.lon-origin.lon+540)%360)-180)*Math.cos(origin.lat*rad),-R*rad*(p.lat-origin.lat)];
 const edges=[];let end=0,last=null;
 for(const s of seg){if(!finite(s.kmStart)||!finite(s.kmEnd)||s.kmEnd<=s.kmStart||Math.abs(s.kmStart-end)>eps||!Array.isArray(s.path)||s.path.length<2||!s.path.every(valid))return null;
 if(last&&distance(last,s.path[0])>0.1)return null;
 const lengths=s.path.slice(1).map((p,i)=>distance(s.path[i],p));const sum=lengths.reduce((a,b)=>a+b,0);if(!finite(sum)||sum<=0)return null;
 let cumulative=0;for(let i=0;i<lengths.length;i++){const l=lengths[i];if(l<=0)continue;const a=project(s.path[i]),b=project(s.path[i+1]),k0=s.kmStart+(s.kmEnd-s.kmStart)*cumulative/sum;cumulative+=l;const k1=s.kmStart+(s.kmEnd-s.kmStart)*cumulative/sum;edges.push({a,b,k0,k1});}end=s.kmEnd;last=s.path.at(-1);
 }
 return Math.abs(end-km)<=eps&&edges.length?{km,edges}:null;
}
export function position(m,k){if(!m||!finite(k)||k<0||k>m.km+eps)return null;const e=m.edges.find(e=>k<e.k1-eps)??m.edges.at(-1);const t=Math.max(0,Math.min(1,(k-e.k0)/(e.k1-e.k0)));return {xy:e.a.map((a,i)=>a+(e.b[i]-a)*t),cap:normalize(Math.atan2(e.b[0]-e.a[0],-(e.b[1]-e.a[1]))/rad)};}
export function camera(m,s,prior=null){const p=position(m,s.km);if(!p)return null;const held=s.etat==='pause'||s.etat==='arrivee';const cap=held&&prior?prior.cap:p.cap;return {xy:p.xy,cap,rotation:prior?prior.rotation-shortest(prior.cap,cap):-cap,held,source:'tangente_trace_simulee',gpsActif:false};}
export function screenPoint(p,c,scale=.48){const x=(p[0]-c.xy[0])*scale,y=(p[1]-c.xy[1])*scale,a=c.rotation*rad;return [ANCHOR[0]+x*Math.cos(a)-y*Math.sin(a),ANCHOR[1]+x*Math.sin(a)+y*Math.cos(a)];}
export function navigationState(m,s,prior=null){return camera(m,s,prior);}
export function safeNav(c,q){return {mode:'simulation_locale_uniquement',orientation:'cap_en_haut',sourceCap:c?.source??null,capMaintenu:!!c?.held,recentrage:!!c,tailleFlechePx:ARROW_SIZE,positionSousCentre:true,cadence:q?.cadence??null,fc:q?.fc??null,phase:q?.phase??null,gpsActif:false,fondRoutier:false,horsLigneValide:false,validationNavigation:false};}
export async function prepare(storage,options={}){const x=await previous(storage,options);x.report.version=VERSION;const m=x.view?.dynamic?routeModel(x.view):null;if(x.view)x.view.navigation=m;const s=initial(),c=m?camera(m,s):null,q=m?instruction(x.view.dynamic,s):null;x.report.navigationSimulee={etat:m?'disponible':'indisponible',...safeNav(c,q),coordonneesMasquees:true};return x;}
export {initial,advance,instruction};
