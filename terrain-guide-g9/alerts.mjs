// Test cues only; no navigation/effort advice. One edge, one signal, no retry burst.
export class Cues {
 constructor(){this.phase='acquisition';this.slot=0;this.events=[];this.hydrationUntil=0;}
 update(step,slot,t){
  if(!step||!Number.isSafeInteger(slot)||slot<0||!Number.isFinite(t))return null;
  const changed=step.id!==this.phase,hydration=slot>this.slot;
  this.phase=step.id;this.slot=Math.max(this.slot,slot);
  if(changed)this.hydrationUntil=0;
  if(hydration&&(!changed&&step.kind!=='still')){this.hydrationUntil=t+15000;return {type:'hydration',slot};}
  if(hydration){this.events.push({time:t,type:'hydration-suppressed',slot,reason:changed?'transition':'stop-window'});}
  if(changed)return {type:step.kind==='still'?'stop':'phase',phase:step.id};
  return null;
 }
 record(cue,t,result){this.events.push({time:t,...cue,result});}
 report(){return {mode:'test-cues-only',audibilityVerified:false,events:this.events.slice()};}
}
export class TestTone {
 constructor(factory=()=>{const C=globalThis.AudioContext??globalThis.webkitAudioContext;return C?new C():null;}){this.factory=factory;this.ctx=null;this.state='not-armed';}
 arm(){try{this.ctx=this.factory();if(!this.ctx){this.state='unavailable';return;}this.state='requested';if(this.ctx.state!=='running')Promise.resolve(this.ctx.resume()).catch(()=>{this.state='blocked';});}catch{this.state='unavailable';}}
 play(type){const c=this.ctx;if(!c||c.state!=='running')return 'not-scheduled';try{const times=type==='stop'?[0,.23]:[0],hz=type==='hydration'?740:type==='stop'?520:660;
  for(const offset of times){const t=c.currentTime+.02+offset,o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.setValueAtTime(hz,t);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.065,t+.025);g.gain.linearRampToValueAtTime(0,t+.17);o.connect(g);g.connect(c.destination);o.onended=()=>{o.disconnect();g.disconnect();};o.start(t);o.stop(t+.18);}return 'scheduled';}catch{return 'failed';}}
 close(){const c=this.ctx;this.ctx=null;try{Promise.resolve(c?.close()).catch(()=>{});}catch{} }
}
