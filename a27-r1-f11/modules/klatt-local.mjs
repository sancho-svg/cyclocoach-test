// A27-R1-F7: isolated simulation resolver. No playback, remote request or browser TTS.
import {profile,clips} from './klatt-catalogue.mjs';
const byTypeText=new Map(clips.map(c=>[JSON.stringify([c.type,c.text]),c]));
const fail=reason=>Object.freeze({ok:false,reason,mode:'simulation',activated:false});
export function resolveLocalClip(message){
 if(message?.mode!=='simulation'||message.activated!==false||message.voiceProfile!=='A27-R1-V/texte-simulation')return null;
 return byTypeText.get(JSON.stringify([message.type,message.text]))??null;
}
export async function prepareLocalClip(message,{getStatus,readLocal,digest}={}){
 const clip=resolveLocalClip(message);if(!clip)return fail('phrase_non_cataloguee');
 if(![getStatus,readLocal,digest].every(f=>typeof f==='function'))return fail('ports_absents');
 function current(){const s=getStatus();return s?.mode==='simulation'&&s.activated===false&&s.running===true&&s.active===message&&s.epoch===message.epoch&&s.cancelRequested===false;}
 try{
  if(!current())return fail('annonce_non_active');
  const data=await readLocal(clip.path);
  if(!current())return fail('annonce_invalidee');
  if(!(data instanceof Uint8Array)||data.byteLength!==clip.bytes)return fail('fichier_invalide');
  const bytes=new Uint8Array(data); // isolate caller buffer from later mutations
  const hash=await digest(bytes.slice());
  if(!current())return fail('annonce_invalidee');
  if(hash!==clip.sha256)return fail('empreinte_invalide');
  return Object.freeze({ok:true,mode:'simulation',activated:false,profile,clip,message,bytes});
 }catch{return fail('ressource_indisponible');}
}
