// Candidate independent of GPS/BLE hardware and audio playback. Monotonic ms only.
export const PERIOD=600000, MAX_GAP=4000;
export class RollingHydration {
  constructor(){this.rollingMs=0;this.last=null;this.highWater=-1;this.slot=0;this.pending=null;this.inFlight=null;this.serial=0;this.ended=false;}
  observe(t,kind){
    if(this.ended)return false;
    if(!Number.isSafeInteger(t)||t<0||!['moving','still','unknown','paused'].includes(kind)) {this.last=null;return false;}
    if(t<=this.highWater){this.last=null;return false;}
    const dt=this.last?t-this.last.t:0;
    if(kind==='moving'&&this.last?.kind==='moving'&&dt<=MAX_GAP){this.rollingMs+=dt;const s=Math.floor(this.rollingMs/PERIOD);if(s>this.slot){this.slot=s;this.pending=s;}}
    this.highWater=t;this.last={t,kind};return true;
  }
  gap(){this.last=null;}
  request({nowMs,navigationBusy=true,audioBusy=true}={}){
    if(this.ended||!Number.isSafeInteger(nowMs)||!this.last||nowMs<this.last.t||nowMs-this.last.t>MAX_GAP||this.last.kind!=='moving'||navigationBusy!==false||audioBusy!==false||this.pending===null||this.inFlight)return null;
    this.inFlight={id:++this.serial,slot:this.pending,text:'Hydratation'};return {...this.inFlight};
  }
  finish(id,completed){if(this.ended||this.inFlight?.id!==id)return false;const {slot}=this.inFlight;this.inFlight=null;if(completed===true&&this.pending===slot)this.pending=null;return true;}
  end(){this.ended=true;this.last=null;this.pending=null;this.inFlight=null;}
  snapshot(){return {rollingMs:this.rollingMs,slot:this.slot,pending:this.pending,inFlight:!!this.inFlight,ended:this.ended};}
}
