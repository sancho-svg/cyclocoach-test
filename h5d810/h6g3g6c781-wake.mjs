// P21 : moteur isolé, sans GPS, Bluetooth, stockage ni réseau.
export function createWake({request, visible=()=>true, now=()=>performance.now(), later=setTimeout, cancel=clearTimeout, notify=()=>{}}={}) {
  let active=false, lock=null, pending=false, releasing=false, epoch=0, timer=null, startAt=null, endAt=null, since=null, total=0, streak=0;
  let state='Prêt', log=[], c={}, pageWasVisible=visible();
  const reset=()=>{c={requests:0,grants:0,refusals:0,losses:0,hidden:0,retries:0,releaseErrors:0};log=[];total=0;streak=0;since=null;}; reset();
  function record(s){state=s;log.unshift(`${Math.floor((now()-(startAt??now()))/1000)} s · ${s}`);log=log.slice(0,30);notify();}
  function closeInterval(){if(since!==null){streak=Math.max(streak,now()-since);total+=now()-since;since=null;}}
  function clearTimer(){if(timer!==null){cancel(timer);timer=null;}}
  function snapshot(){const held=!!(active&&visible()&&lock&&!lock.released&&!releasing);return {active,pending,releasing,cleanupNeeded:!!lock&&!lock.released&&!active,held,state,available:typeof request==='function',elapsed:startAt===null?0:Math.max(0,(endAt??now())-startAt),protectedMs:total+(held&&since!==null?now()-since:0),continuousMs:held&&since!==null?now()-since:0,longestMs:Math.max(streak,held&&since!==null?now()-since:0),...c,log:[...log]};}
  function retry(){if(!active||!visible()||pending||releasing||lock||timer!==null||c.retries>=3||typeof request!=='function')return;timer=later(()=>{timer=null;if(active&&visible()&&!pending&&!releasing&&!lock){c.retries++;void acquire();}},[3000,8000,15000][c.retries]);}
  // Le navigateur peut livrer release avant visibilitychange. Observer la visibilité
  // courante dans les deux callbacks, et ne compter qu'une transition visible -> masquée.
  function markHidden(){if(!pageWasVisible)return false;pageWasVisible=false;c.hidden++;epoch++;clearTimer();closeInterval();record('Page masquée · protection suspendue');return true;}
  function lost(s){if(lock!==s)return;closeInterval();lock=null;if(releasing)return;if(active){if(!visible()){markHidden();record('Verrou libéré alors que la page est masquée');}else{c.losses++;record('Protection interrompue en page visible · cause non établie');retry();}}else record('Protection libérée');}
  async function release(s){if(!s)return true;releasing=true;closeInterval();notify();try{await s.release();if(!s.released)throw Error('Libération non confirmée');if(lock===s)lock=null;return true;}catch{c.releaseErrors++;if(!s.released)lock=s;else if(lock===s)lock=null;record('Libération non confirmée : réessayer l’arrêt ou fermer la page');return false;}finally{releasing=false;notify();}}
  async function acquire(){if(!active||!visible()||pending||releasing||lock)return; if(typeof request!=='function'){record('API anti-veille indisponible');return;}const e=epoch;pending=true;c.requests++;record('Demande de protection en cours');let s;try{s=await request();if(!s||typeof s.release!=='function'||typeof s.addEventListener!=='function'||s.released!==false)throw Error('Verrou absent ou déjà libéré');}catch{pending=false;if(active&&epoch===e){c.refusals++;record('Demande refusée ou verrou non confirmé');retry();}else {if(!active)record('Essai arrêté · aucune protection acquise');else {notify();if(visible())retry();}}return;}
    pending=false;if(!active||epoch!==e||!visible()){const ok=await release(s);if(ok&&active&&visible())retry();else if(ok&&!active)record('Essai arrêté · protection libérée');return;}
    lock=s;s.addEventListener('release',()=>lost(s),{once:true});if(s.released){lost(s);return;}c.grants++;since=now();record('Protection anti-veille active');
  }
  async function start(){if(active||pending||releasing||lock)return false;reset();pageWasVisible=visible();epoch++;active=true;startAt=now();endAt=null;record('Essai démarré');await acquire();return true;}
  async function stop(){if(active){active=false;epoch++;endAt=now();clearTimer();closeInterval();}const s=lock;if(releasing){record('Arrêt demandé · libération en cours');return;}if(s){const ok=await release(s);if(!ok)return;}record(pending?'Arrêt demandé · demande en attente de libération':'Essai arrêté · protection libérée');}
  async function visibility(){if(!active)return;if(!visible()){markHidden();if(lock&&!releasing){const ok=await release(lock);if(ok&&!active)record('Essai arrêté · protection libérée');}if(active&&visible())retry();}else{pageWasVisible=true;if(lock&&!lock.released&&!releasing){if(since===null)since=now();record('Protection anti-veille active');}else record('Page visible · reprise autorisée si possible');retry();}}
  function tick(){if(lock&&lock.released&&!releasing)lost(lock);notify();}
  return {start,stop,visibility,tick,snapshot};
}
