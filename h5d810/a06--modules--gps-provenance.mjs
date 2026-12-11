// Prototype isolé : aucune API GPS, voix, réseau, stockage ni donnée réelle.
// Acquisition civile et réception monotone séparées ; aucune pente inférée de l'altitude GPS.
export function createGpsProvenance({mode,inspectFix,createMotionObserver,displacement}={}){
 if(mode!=='simulation'||![inspectFix,createMotionObserver,displacement].every(f=>typeof f==='function'))throw Error('Simulation et modules historiques requis');
 const maxAge=5000, motion=createMotionObserver();let now=-1,epoch=0,generation=0,active=false,slot=null;
 const finite=Number.isFinite;
 function clock(t){if(!finite(t)||t<0||t<now)throw Error('Horloge monotone invalide');now=t;}
 function clear(s,status){s.fix=null;s.sourceAt=null;s.speedAt=null;s.eventId=null;s.count=0;s.status=status;motion.reset();}
 function expire(s,t){if(s.sourceAt!==null&&t-s.sourceAt>=maxAge)clear(s,'expired');}
 function reset(t,on){clock(t);active=on;slot=null;motion.reset();if(on)epoch++;}
 function connect(t){clock(t);if(!active)throw Error('Session suspendue');const token=Object.freeze({epoch,generation:++generation});slot={token,connectedAt:t,lastId:0,lastReceipt:null,lastTimestamp:null};clear(slot,'waiting');return token;}
 function disconnect(token,t){if(!slot||slot.token!==token)return false;clock(t);slot=null;motion.reset();return true;}
 function failure(token,t){if(!slot||slot.token!==token)return false;clock(t);clear(slot,'unavailable');return true;}
 function receive(token,p,t){const s=slot;if(!active||!s||s.token!==token)return 'old-link';
  if(!p||p.mode!=='simulation'||!Number.isSafeInteger(p.id)||p.id<1||!finite(p.receivedAt)||p.receivedAt<s.connectedAt||!finite(p.wallAtReceipt)||!finite(t)||p.receivedAt>t)return 'rejected';
  if(p.id<=s.lastId||s.lastReceipt!==null&&p.receivedAt<s.lastReceipt)return 'replay';
  clock(t);expire(s,t);s.lastId=p.id;s.lastReceipt=p.receivedAt;
  const ts=p.position?.timestamp;const age=p.wallAtReceipt-ts;
  if(!finite(ts)||ts<0||!finite(age)||age<0){clear(s,'invalid');return s.status;}
  if(s.lastTimestamp!==null&&ts<=s.lastTimestamp)return 'replay-fix';
  // Source watermark retained through loss within this watch; no repeated cached fix can confirm.
  s.lastTimestamp=ts;
  const at=p.receivedAt-age;
  if(at<s.connectedAt||t-at>=maxAge){clear(s,'stale-on-arrival');return s.status;}
  const q=inspectFix(p.position,p.wallAtReceipt);
  if(!q.fix){clear(s,q.quality==='imprécise'?'inaccurate':'invalid');return s.status;}
  const f={...q.fix,timestamp:at};
  if(s.fix){const dt=(at-s.sourceAt)/1000;
   if(dt<=0){clear(s,'clock-inconsistent');return s.status;}
   if(displacement(s.fix,f).metres>s.fix.accuracy+f.accuracy+25*dt){clear(s,'jump');return s.status;}
  }
  const before=motion.diagnostic().confirmed;const result=motion.push(f);if(!result.ok){clear(s,result.reason==='saut'?'jump':'invalid');return s.status;}
  if(motion.diagnostic().confirmed>before)s.speedAt=at;
  if(motion.state().speed===null)s.speedAt=null;
  s.fix=f;s.sourceAt=at;s.eventId=p.id;s.count=Math.min(2,s.count+1);s.status=s.count===2?'confirmed':'confirmation';return s.status;
 }
 function sample(t){clock(t);const s=slot;if(s)expire(s,t);const confirmed=s?.status==='confirmed';const m=motion.state();const speed=confirmed&&s.speedAt!==null&&t-s.speedAt<maxAge&&finite(m.speed)&&m.speed>=0&&m.speed<=90?m.speed:null;
  return Object.freeze({mode:'simulation',origin:'injected-gps',active,epoch,at:t,activated:false,gps:Object.freeze({generation:s?.token.generation??null,status:!active?'suspended':s?.status??'unlinked',confirmations:s?.count??0,eventId:s?.eventId??null,sourceAt:s?.sourceAt??null,position:confirmed?Object.freeze({latitude:s.fix.latitude,longitude:s.fix.longitude,accuracy:s.fix.accuracy}):null,speed,speedAt:speed===null?null:s.speedAt,speedOrigin:speed===null?null:'estimated-motion-C732',grade:null,gradeOrigin:null,routeCertain:false})});
 }
 return Object.freeze({start:t=>reset(t,true),suspend:t=>reset(t,false),connect,disconnect,failure,receive,sample});
}
