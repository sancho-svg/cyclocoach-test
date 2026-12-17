import {Guide,STEPS} from './engine.mjs';
import {createRecorder,inspectTrace} from './recorder.mjs';
// Stop requests are optional observation windows. Never assert a stop that was not observed.
export class FieldGuide extends Guide{
 constructor(){super(STEPS);this.entered=0;}
 advance(t){super.advance(t);this.entered=t;}
 tick(t){
  if(this.step.kind==='ready'&&t>=120000||this.step.kind==='still'&&t-this.entered>=300000){
   this.events.push({type:'phase-non-observee',id:this.step.id,elapsedMs:t});
   this.i++;this.ms=0;this.last=null;this.lastClass='unknown';this.entered=t;
   this.events.push({type:'consigne',id:this.step.id,elapsedMs:t});return true;
  }
  return false;
 }
}
export class PrivateCapture{
 constructor(){this.r=createRecorder();this.r.prepare();this.lastFix=null;this.startLate=false;}
 observe(pos,wall,mono){
  // At most one observation per second, preserving actual timestamps (never interpolated).
  const t=pos?.timestamp;
  if(Number.isFinite(t)&&this.lastFix!==null&&t-this.lastFix<1000&&t>=this.lastFix)return;
  if(Number.isFinite(t)&&t>=0)this.lastFix=t;
  this.r.observe(pos,wall,mono);
  if(this.r.phase()==='readying'&&!this.startLate)this.r.start(wall,true);
 }
 expire(){if(this.r.phase()==='readying')this.startLate=true;}
 flag(reason){this.r.flag(reason);}
 stop(wall,reason){if(this.r.phase()==='recording'){if(reason!=='Arrêt volontaire')this.r.flag(reason==='Page masquée'?'hidden':reason==='Protection anti-veille perdue'?'wake-lock':reason==='Limite 180 minutes'?'limit':'interrupted');this.r.stop(wall,true);}}
 raw(){return this.r.snapshot();}
 summary(){
  const t=this.raw(),q=inspectTrace(t);
  return {...q,phase:t.phase,points:t.points.length,rejected:t.rejected,issues:t.issues.slice(),lateStartPrevented:this.startLate,privateCoordinatesExported:false,coordinatesExported:false,referenceApproved:false};
 }
}
