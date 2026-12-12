// F10 : banc navigateur isolé, jamais branché aux séances réelles.
// La fin atteste l'arrêt observé de l'élément HTMLMediaElement, pas du haut-parleur physique.
export function createBrowserAudioPort({mode,guard,makeAudio=()=>new Audio(),urls=URL}={}){
 if(mode!=='simulation'||typeof guard!=='function')throw Error('Banc simulation uniquement');
 let slot=null;const journal=[];let disposed=false;
 const note=(q,event)=>{journal.push({id:q.id,event});if(journal.length>256)journal.shift();};
 const valid=q=>{try{return guard(q.job)===true;}catch{return false;}};
 function complete(q,outcome){
  if(slot!==q||q.closing)return;
  q.closing=true;note(q,'arret_demande');
  try{q.audio.pause();q.audio.removeAttribute('src');q.audio.load();
   if(!q.audio.paused||q.audio.hasAttribute('src'))throw Error('arrêt non confirmé');
  }catch{q.closing=false;note(q,'arret_incertain');return;}
  for(const [e,f] of q.listeners)q.audio.removeEventListener(e,f);
  try{urls.revokeObjectURL(q.url);}catch{note(q,'liberation_url_incertaine');}
  slot=null;note(q,outcome);q.callback(outcome);
 }
 function start(job,callback){
  if(disposed||slot)throw Error('port indisponible');
  if(job?.mode!=='simulation'||job.activated!==false||!(job.bytes instanceof Uint8Array)||!Number.isSafeInteger(job.id)||typeof callback!=='function')throw Error('job invalide');
  // Refus avant création/lecture : aucune activité audio n'a commencé.
  const q={id:job.id,job,callback,listeners:[],closing:false,started:false};
  if(!valid(q)){note(q,'annulation_avant_creation');callback('cancelled');return;}
  q.audio=makeAudio();q.url=urls.createObjectURL(new Blob([job.bytes],{type:'audio/mpeg'}));slot=q;
  const on=(e,f)=>{q.listeners.push([e,f]);q.audio.addEventListener(e,f);};
  on('playing',()=>{if(slot!==q)return;if(!valid(q)){complete(q,'cancelled');return;}q.started=true;note(q,'playing');});
  on('ended',()=>{if(slot===q)complete(q,valid(q)?'ended':'cancelled');});
  on('error',()=>{if(slot===q)complete(q,'error');});
  on('pause',()=>{if(slot===q&&!q.closing&&q.audio.paused&&!q.audio.ended)complete(q,'cancelled');});
  try{q.audio.preload='auto';q.audio.src=q.url;if(!valid(q)){complete(q,'cancelled');return;}
   note(q,'play_demande');Promise.resolve(q.audio.play()).then(()=>{if(slot===q&&!valid(q))complete(q,'cancelled');},()=>{if(slot===q)complete(q,'error');});
  }catch{complete(q,'error');}
 }
 function stop(id){if(slot?.id===id)complete(slot,'cancelled');}
 function poll(){if(slot&&!valid(slot))complete(slot,'cancelled');}
 function dispose(){disposed=true;if(slot)complete(slot,'cancelled');}
 return Object.freeze({start,stop,poll,dispose,get status(){return {active:slot?.id??null,started:slot?.started??false,paused:slot?.audio.paused??true,disposed,journal:journal.map(x=>({...x}))};}});
}
