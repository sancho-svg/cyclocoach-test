// F8: simulation only; exact qualified candidate required. No playback.
import {profile} from './klatt-catalogue.mjs';
import {navigationClips} from './klatt-navigation-catalogue.mjs';
import {resolveLocalClip} from './klatt-local.mjs';
const catalog=new Map(navigationClips.map(c=>[c.text,c]));
const fail=reason=>Object.freeze({ok:false,reason,mode:'simulation',activated:false});
export function resolveNavigationClip(m,c){
 if(m?.type!=='navigation'||m.mode!=='simulation'||m.activated!==false||m.voiceProfile!=='A27-R1-V/texte-simulation'||c?.type!=='navigation'||c.origin!=='C45-local-road-nodes-simulation'||!m.routeRevision||m.routeRevision!==c.routeRevision||!m.eventId||m.eventId!==c.eventId||m.text!==c.text)return null;
 const d=c.distanceM,md=m.distanceM;if(!Number.isFinite(d)||!Number.isFinite(md)||d<0||d>150||md<0||md>150)return null;
 const stage=x=>Math.round(x)<=25?'imminente':'approche';
 const rounded=x=>Math.max(30,Math.round(Math.round(x)/10)*10);
 if(stage(d)!==c.stage||stage(md)!==c.stage||!c.eventId.endsWith('-'+c.stage))return null;
 const clip=catalog.get(m.text);
 if(clip){if(clip.stage!==c.stage||c.stage==='approche'&&(clip.distanceM!==rounded(d)||clip.distanceM!==rounded(md)))return null;return clip;}
 if(c.stage==='imminente'&&['Tournez à gauche.','Tournez à droite.','Bifurquez à gauche.','Bifurquez à droite.'].includes(m.text))return resolveLocalClip(m);
 return null;
}
export async function prepareNavigationClip(m,{getStatus,getCandidate,readLocal,digest}={}){
 if(![getStatus,getCandidate,readLocal,digest].every(f=>typeof f==='function'))return fail('ports_absents');
 const active=()=>{const s=getStatus();return s?.mode==='simulation'&&s.activated===false&&s.running===true&&s.active===m&&s.epoch===m.epoch&&s.cancelRequested===false;};
 try{
  if(!active())return fail('annonce_non_active');
  const clip=resolveNavigationClip(m,getCandidate());if(!clip)return fail('manoeuvre_non_confirmee');
  const current=()=>active()&&resolveNavigationClip(m,getCandidate())===clip;
  const data=await readLocal(clip.path);if(!current())return fail('annonce_invalidee');
  if(!(data instanceof Uint8Array)||data.byteLength!==clip.bytes)return fail('fichier_invalide');
  const bytes=new Uint8Array(data);const hash=await digest(bytes.slice());if(!current())return fail('annonce_invalidee');
  if(hash!==clip.sha256)return fail('empreinte_invalide');
  return Object.freeze({ok:true,mode:'simulation',activated:false,profile,clip,message:m,bytes});
 }catch{return fail('ressource_indisponible');}
}
