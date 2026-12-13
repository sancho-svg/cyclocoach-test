import {expected} from './catalogue.mjs';
import {inspectPack} from './core.mjs';
export const PACK_HASH='498ad7da3189cb8243b2e20dd6358cb8f12a30a1db50864031b9839bae28a693';
const fixed=new Map(expected.slice(0,12).map((e,i)=>[e.text,{id:e.id,type:i<2?'cadence':i<4?'braquet':i===4?'confirmation':i===5?'hydratation':i<9?'alerte':'navigation'}]));
const nav=new Map(expected.slice(12).map(e=>[e.text,e.id]));
const verified=new WeakMap();
export async function verifyLibrary(buffer){const l=await inspectPack(buffer);if(l.hash!==PACK_HASH||l.count!==152)throw Error('Bibliothèque différente de celle validée P1');const token=Object.freeze({hash:l.hash,count:l.count,profile:l.profile});verified.set(token,l.clips);return token;}
export function resolve(m,c){if(m?.mode!=='simulation'||m.activated!==false||m.voiceProfile!=='A27-R1-V/texte-simulation')return null;const f=fixed.get(m.text);if(f)return f.type===m.type?f.id:null;
 if(m.type!=='navigation'||c?.type!=='navigation'||c.origin!=='C45-local-road-nodes-simulation'||!m.routeRevision||m.routeRevision!==c.routeRevision||!m.eventId||m.eventId!==c.eventId||m.text!==c.text)return null;
 const id=nav.get(m.text);if(!id)return null;const d=c.distanceM,md=m.distanceM;if(![d,md].every(x=>Number.isFinite(x)&&x>=0&&x<=150))return null;
 const stage=x=>Math.round(x)<=25?'imminente':'approche',round=x=>Math.max(30,Math.round(Math.round(x)/10)*10);if(stage(d)!==c.stage||stage(md)!==c.stage||!c.eventId.endsWith('-'+c.stage))return null;
 const prefix=/^(\d+)-/.exec(id);return c.stage==='imminente'?!prefix?id:null:prefix&&Number(prefix[1])===round(d)&&Number(prefix[1])===round(md)?id:null;
}
// Exact pack only, read-only verified clips, no fallback TTS, no remote fetch.
export function createPlayer({library,getStatus,take,finish,getCandidate,port,visible=()=>true}){const clips=verified.get(library);if(!clips||![getStatus,take,finish,getCandidate,port?.start,port?.stop].every(x=>typeof x==='function'))throw Error('Ports ou bibliothèque invalides');let slot=null,seq=0,fault=null,calling=false;
 const current=q=>{try{const s=getStatus();return visible()&&s.mode==='simulation'&&s.activated===false&&s.running&&s.active===q.m&&s.epoch===q.m.epoch&&!s.cancelRequested&&resolve(q.m,getCandidate())===q.clip;}catch{return false;}};
 const invoke=f=>{const before=calling;calling=true;try{return f();}finally{calling=before;}};
 function release(q,outcome){if(slot!==q)return false;try{const a=invoke(()=>finish(q.m,outcome));if(a?.message!==q.m||a.outcome!==outcome)throw Error();}catch{fault='acquittement incertain';q.phase='blocked';return false;}slot=null;return true;}
 function cancel(q){if(q.phase==='stopping'||q.phase==='blocked')return;q.phase='stopping';try{invoke(()=>port.stop(q.id));}catch{fault='arrêt incertain';}}
 function poll(){if(slot&&!current(slot))cancel(slot);return status();}
 function pump(){if(calling||fault||!visible())return false;if(slot){poll();return false;}let m;try{m=invoke(take);}catch{fault='prise incertaine';return false;}if(!m)return false;let clip=null;try{clip=resolve(m,getCandidate());}catch{}const q={id:++seq,m,clip,phase:'playing'};slot=q;if(!clip||!clips.has(clip)){release(q,'error');return false;}if(!current(q)){release(q,'cancelled');return false;}
 try{invoke(()=>port.start({id:q.id,clip,blob:clips.get(clip),valid:()=>slot===q&&q.phase==='playing'&&current(q)},e=>{if(slot!==q||!['ended','error','cancelled'].includes(e))return false;return release(q,q.phase==='stopping'||!current(q)?'cancelled':e);}));}catch{fault='démarrage incertain';cancel(q);return false;}if(slot===q&&!current(q))cancel(q);return true;}
 function status(){return {phase:slot?.phase??'idle',active:slot?.clip??null,fault};}return {pump,poll,status};}
// Terminal attests paused element and removed source, not physical loudspeaker.
export function createAudioPort({makeAudio=()=>new Audio(),urls=URL}={}){let slot=null;const journal=[];const note=(q,event)=>{if(journal.length<10000)journal.push({id:q.id,clip:q.clip,event,time:new Date().toISOString()});};
 function complete(q,outcome){if(slot!==q||q.closing)return;q.closing=true;try{q.audio.pause();q.audio.removeAttribute('src');q.audio.load();if(!q.audio.paused||q.audio.hasAttribute('src'))throw Error();}catch{q.closing=false;note(q,'arrêt incertain');return;}for(const [e,f] of q.listeners)q.audio.removeEventListener(e,f);try{urls.revokeObjectURL(q.url);}catch{}slot=null;note(q,outcome);q.callback(outcome);}
 function start(job,callback){if(slot)throw Error('Port occupé');if(!(job.blob instanceof Blob)||job.blob.type!=='audio/wav'||!job.valid())throw Error('Job invalide');const q={...job,callback,listeners:[],closing:false,audio:makeAudio()};q.url=urls.createObjectURL(job.blob);slot=q;
 const on=(e,f)=>{q.listeners.push([e,f]);q.audio.addEventListener(e,f);};const valid=()=>slot===q&&q.valid();on('playing',()=>{if(!valid())complete(q,'cancelled');else note(q,'playing');});on('ended',()=>complete(q,valid()?'ended':'cancelled'));on('error',()=>complete(q,'error'));on('pause',()=>{if(!q.closing&&!q.audio.ended)complete(q,'cancelled');});
 try{q.audio.src=q.url;if(!valid()){complete(q,'cancelled');return;}note(q,'play');Promise.resolve(q.audio.play()).then(()=>{if(slot===q&&!valid())complete(q,'cancelled');},()=>complete(q,'error'));}catch{complete(q,'error');}}
 return {start,stop:id=>{if(slot?.id===id)complete(slot,'cancelled');},get journal(){return journal.slice();}};}
