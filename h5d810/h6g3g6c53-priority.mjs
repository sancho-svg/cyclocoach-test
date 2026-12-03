// C53: simulation-only arbiter. The caller must never supply live measurements.
const ROAD={left:'Tournez à gauche.',right:'Tournez à droite.',off:'Hors parcours. Recalcul en cours.',return:'Itinéraire recalculé.',join:'Parcours retrouvé.',round:'Rond-point, deuxième sortie.'};
const CAD={easier:'Rajoute une dent.',harder:'Enlève une dent.'};
export class PriorityPilot {
 constructor({transport,event=()=>{}}){this.transport=transport;this.event=event;this.reset();}
 reset(){this.stop();this.activeSec=0;this.pauseSec=0;this.nextWater=600;this.pending=[];this.road=null;this.busyRoad=false;this.moving=true;this.advice=null;this.seq=0;this.failed=false;}
 start(){this.reset();this.running=true;this.emit('Banc fictif démarré');}
 emit(message){this.event(message,this);}
 stop(){this.running=false;this.cancel();this.advice=null;}
 cancel(){if(!this.active)return;const a=this.active;this.active=null;this.token=(this.token||0)+1;this.transport.cancel();this.emit('Interrompue : '+a.text);}
 roll(seconds){if(!this.running||!Number.isInteger(seconds)||seconds<=0||seconds>600)return;this.moving=true;this.activeSec+=seconds;while(this.activeSec>=this.nextWater){this.pending.push(this.nextWater);this.nextWater+=600;}this.tick();}
 pause(seconds){if(!this.running||!Number.isInteger(seconds)||seconds<=0||seconds>600)return;this.moving=false;this.pauseSec+=seconds;this.advice=null;this.tick();}
 roadEvent(type){if(!this.running||!Object.hasOwn(ROAD,type))return;this.busyRoad=true;this.road={kind:'road',id:++this.seq,text:ROAD[type]};this.advice=null;this.tick();}
 clearRoad(){if(!this.running)return;this.road=null;this.busyRoad=false;this.tick();}
 cadence(advice){if(!this.running||advice?.source!=='simulation'||!Object.hasOwn(CAD,advice.direction)||!this.moving||this.busyRoad||this.pending.length||this.active||this.failed)return false;this.advice={kind:'cadence',id:++this.seq,text:CAD[advice.direction]};this.tick();return true;}
 loss(){this.advice=null;if(this.active?.kind==='cadence')this.cancel();this.tick();}
 retry(){if(!this.running)return;this.failed=false;this.tick();}
 tick(){if(!this.running)return;const desired=this.road??(!this.busyRoad&&this.moving?(this.pending.length?{kind:'water',id:this.pending[0],text:'Hydratation.'}:this.advice):null);
  if(this.active){const a=this.active;if(desired?.kind===a.kind&&desired.id===a.id)return;this.cancel();if(a.kind==='cadence')this.advice=null;}
  if(!desired||this.failed)return;
  // Cadence is never queued for later. GPS and water remain until acknowledged.
  const a=desired;this.active=a;const token=this.token=(this.token||0)+1;this.emit('Début : '+a.text);
  const finish=ok=>{if(this.active!==a||this.token!==token)return;this.active=null;if(a.kind==='cadence')this.advice=null;if(ok){if(a.kind==='road'&&this.road?.id===a.id)this.road=null;if(a.kind==='water'&&this.pending[0]===a.id)this.pending.shift();this.emit('Terminée : '+a.text);this.tick();}else{this.failed=true;this.emit('Échec vocal : '+a.text);}};
  try{this.transport.speak(a.kind==='water'?a.text:'Simulation. '+a.text,()=>finish(true),()=>finish(false));}catch{finish(false);}
 }
}
