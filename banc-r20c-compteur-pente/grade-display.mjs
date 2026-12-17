// R20C: local observation and explicit simulation only. This module has no production approval path.
import {buildProfile,OrderedProfileMatch} from '../banc-r20a-profil-altimetrique/profile.mjs';
import {demCandidate} from '../banc-r20b-altimetrie-locale/from-dem.mjs';
import {AltitudeTrend} from '../terrain-guide-g9/trend.mjs';
import {grid,validRange,bandOf} from '../terrain-guide-g9/range.mjs';

const finite=Number.isFinite,validTime=t=>finite(t)&&t>=0;
export const MAX_AGE_MS=4000;
const absFormat=new Intl.NumberFormat('fr-FR',{minimumFractionDigits:1,maximumFractionDigits:1,useGrouping:false});
const noGrade=reason=>({source:'unavailable',value:null,spanM:null,reason,referenceCandidate:null,syntheticBand:null,qualified:false,productionApproved:false,target:null,demoTarget:null,voiceAllowed:false,navigationAuthorized:false});
function numberText(value,approximate){
 if(!finite(value)||Math.abs(value)>25)return '—';
 // Do not turn a small, unqualified slope into an apparently measured zero.
 if(Math.abs(value)<.05&&approximate)return '≈ faible';
 return (approximate?'≈ ':'')+(value<-.05?'−':value>=.05?'+':'')+absFormat.format(Math.abs(value))+' %';
}
export function displayModel(state){
 const mode=state.source,known=mode==='synthetic-local'||mode==='gps-trailing',sim=mode==='synthetic-local';
 const note=sim?'Simulation · moyenne locale 40 m':mode==='gps-trailing'?'Indicatif · moyenne arrière '+Math.round(state.spanM)+' m':'Pente indisponible';
 return {gradeText:known?numberText(state.value,!sim||state.syntheticBand===null):'—',gradeNote:note,gradeLabel:'Pente (%)',targetText:state.demoTarget?.join('–')??'—',targetNote:state.demoTarget?'Cible fictive · ne pas suivre':'Aucune cible qualifiée',targetLabel:'Cadence cible',isSimulation:sim};
}
function allowedFix(f,now){
 return f&&validTime(f.t)&&f.t<=now&&now-f.t<=MAX_AGE_MS&&f.moving===true&&finite(f.accuracy)&&f.accuracy>0&&f.accuracy<=15&&finite(f.speedMps)&&f.speedMps>=1.5&&f.speedMps<=25;
}
export class GradeDisplay{
 #matcher;#trend=new AltitudeTrend();#lastT=null;#lastNow=null;#state=noGrade('awaiting-fix');#band=null;#since=null;#mode;
 constructor({mode='observation',points=null,demPayload=null,source='cartographic-unreviewed',syntheticVerticalToleranceM=null}={}){
  if(!['observation','simulation'].includes(mode))throw Error('invalid-mode');
  if(demPayload!==null&&(points!==null||mode!=='observation'||source!=='cartographic-unreviewed'))throw Error('incompatible-dem-input');
  if(mode==='simulation'&&(points===null||source!=='synthetic-test'))throw Error('synthetic-profile-required');
  if(mode==='observation'&&source==='synthetic-test')throw Error('synthetic-not-real');
  this.#mode=mode;
  this.#matcher=demPayload!==null?new OrderedProfileMatch(demCandidate(demPayload)):points===null?null:new OrderedProfileMatch(buildProfile(points,{source,syntheticVerticalToleranceM}));
 }
 #clearBand(){this.#band=null;this.#since=null;}
 #reset(reason){this.#matcher?.reset();this.#trend.reset();this.#lastT=null;this.#clearBand();this.#state=noGrade(reason);return this.#state;}
 #clock(now){if(!validTime(now)||this.#lastNow!==null&&now<this.#lastNow){this.#reset('clock-invalid');return false;}this.#lastNow=now;return true;}
 #result(){return {...this.#state,referenceCandidate:this.#state.referenceCandidate?{...this.#state.referenceCandidate}:null,demoTarget:this.#state.demoTarget?[...this.#state.demoTarget]:null, ...displayModel(this.#state),isSimulation:this.#mode==='simulation'};}
 reset(){this.#reset('reset');this.#lastNow=null;return this.#result();}
 // Call only for new fix evidence; use read() to repaint/expire without manufacturing measurements.
 observe({nowMs,fix,cadence=null}={}){
  if(!this.#clock(nowMs))return this.#result();
  if(!allowedFix(fix,nowMs)){this.#reset('fix-unqualified-or-stale');return this.#result();}
  if(this.#lastT!==null&&(fix.t<=this.#lastT||fix.t-this.#lastT>MAX_AGE_MS)){
   const duplicate=fix.t<=this.#lastT;this.#reset(duplicate?'duplicate-or-reversed-fix':'continuity-gap');
   if(duplicate)return this.#result();
  }
  this.#lastT=fix.t;
  const match=this.#matcher?.observe(fix),g=match?.grade;
  const trend=this.#trend.observe({t:fix.t,d:fix.distanceM,z:fix.altitude,verticalAccuracy:fix.verticalAccuracy,eligible:fix.distanceQualified===true});
  let state=noGrade(g?.reason??match?.reason??trend.reason);
  // A real reference candidate is only diagnosable, not authorized for the main slope or a cadence.
  if(g?.short&&finite(g.short.mean)&&Math.abs(g.short.mean)<=25){
   state.referenceCandidate={value:g.short.mean,spanM:40,reason:g.reason,qualified:false};
  }
  if(this.#mode==='simulation'&&state.referenceCandidate){
   const b=g.syntheticBand;
   const band=Number.isInteger(b)&&b>=0&&b<grid.length&&bandOf(g.short.mean)===b?b:null;
   state={...state,source:'synthetic-local',value:g.short.mean,spanM:40,syntheticBand:band};
   // The old fictive target is cleared immediately on a class change or loss of cadence.
   const pedalling=cadence?.fresh===true&&cadence.safe===true&&finite(cadence.value)&&cadence.value>0&&cadence.value<=220;
   if(band!==null&&validRange(grid[band])&&pedalling){
    if(this.#band!==band){this.#band=band;this.#since=fix.t;}
    if(fix.t-this.#since>=3000)state.demoTarget=[...grid[band]];
   }else this.#clearBand();
  }else{
   this.#clearBand();
   if(this.#mode==='observation'&&finite(trend.value)&&trend.qualified===false&&trend.reason==='indicative-only'){
    state={...state,source:'gps-trailing',value:trend.value,spanM:trend.spanM,reason:trend.reason};
   }
  }
  this.#state=state;return this.#result();
 }
 read(nowMs){
  if(!this.#clock(nowMs))return this.#result();
  if(this.#lastT!==null&&nowMs-this.#lastT>MAX_AGE_MS)this.#reset('fix-expired');
  return this.#result();
 }
}
