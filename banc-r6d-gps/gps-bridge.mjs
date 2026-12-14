import {GPSEvidence} from '../terrain-guide-g2/engine.mjs';
import {MAX_GAP} from '../banc-r6-hydratation/clock.mjs';
// Pure bridge for a single session. All monotonic inputs are integer elapsed milliseconds.
export const MAX_AGE=2000,CLOCK_TOLERANCE=250;
const mono=n=>Number.isSafeInteger(n)&&n>=0;
export class GpsRollingBridge{
 constructor(){this.gps=new GPSEvidence();this.now=-1;this.received=-1;this.capture=-1;this.cutoff=-1;this.offset=null;this.evidence=null;this.paused=false;this.ended=false;}
 clear(){this.gps.reset();this.evidence=null;}
 advance(n){if(!mono(n)||n<this.now){this.clear();return false;}this.now=n;return true;}
 transition(n,paused){if(this.ended||!this.advance(n)||typeof paused!=='boolean')return false;if(paused!==this.paused){this.paused=paused;this.cutoff=n;this.clear();}return true;}
 error(n){if(this.ended)return;this.advance(n);this.cutoff=Math.max(this.cutoff,this.now);this.clear();}
 stop(n){this.advance(n);this.ended=true;this.clear();}
 ingest(position,wall,n){
  if(this.ended||!this.advance(n))return false;
  const stamp=position?.timestamp,age=wall-stamp;
  if(!Number.isSafeInteger(wall)||!Number.isSafeInteger(stamp)||!Number.isSafeInteger(age)||age<0||age>MAX_AGE||n<=this.received){this.clear();return false;}
  this.received=n;const offset=wall-n,cap=n-age,changed=this.offset!==null&&Math.abs(offset-this.offset)>CLOCK_TOLERANCE;this.offset=offset;
  if(changed){this.cutoff=n;this.clear();return false;}
  if(cap<0||cap<=this.capture||cap<=this.cutoff){this.clear();return false;}
  this.capture=cap;
  if(this.paused){this.clear();return false;}
  const r=this.gps.ingest(position,wall,cap);
  if(!r.sample){this.clear();return false;}
  this.evidence=Object.freeze({timeMs:cap,kind:r.kind});return true;
 }
 view(n){
  if(!this.advance(n)||this.ended||this.paused||!this.evidence||n-this.evidence.timeMs>MAX_GAP){this.clear();return {gpsOK:false,rollingEvidence:null,suspended:this.paused||this.ended};}
  return {gpsOK:true,rollingEvidence:{...this.evidence},suspended:false};
 }
}
