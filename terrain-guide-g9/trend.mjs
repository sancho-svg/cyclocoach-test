// A non-calibrated trailing mean. Never a qualification, cadence input, or instantaneous grade.
// Inputs: actual qualified-motion distances, raw altitude only when vertical accuracy is absent.
const finite=Number.isFinite;
const blank=reason=>({value:null,spanM:null,shortSpanM:null,disagreement:null,reason,reference:'uncalibrated-gps-trailing',qualified:false});
function estimate(points,min,max){
 const end=points.at(-1),start=[...points].reverse().find(p=>end.d-p.d>=min);
 if(!start||end.d-start.d>max)return null;
 const series=points.filter(p=>p.d>=start.d);if(series.length<8)return null;
 const span=end.d-start.d,z=100*(end.z-start.z)/span;
 if(!finite(z)||Math.abs(z)>25)return null;
 return {z,span};
}
export class AltitudeTrend{
 constructor(){this.points=[];this.last=null;this.result=blank('awaiting-samples');}
 reset(reason='continuity-reset'){this.points=[];this.last=null;this.result=blank(reason);return this.result;}
 observe({t,d,z,verticalAccuracy,eligible}){
  if(eligible!==true||!finite(t)||t<0||!finite(d)||d<0||!finite(z)||verticalAccuracy!==null)return this.reset('not-eligible');
  const p={t,d,z};const q=this.last;
  if(q&&(t<=q.t||t-q.t>4000||d<=q.d||d-q.d>35||Math.abs(z-q.z)>25))this.reset('continuity-reset');
  this.last=p;this.points.push(p);this.points=this.points.filter(q=>p.d-q.d<=240&&p.t-q.t<=150000).slice(-600);
  const a=estimate(this.points,100,135),b=estimate(this.points,200,235);
  if(!a||!b){this.result=blank('window-too-short');return this.result;}
  const diff=Math.abs(a.z-b.z);if(diff>1.5){this.result={...blank('windows-disagree'),disagreement:diff};return this.result;}
  this.result={value:b.z,spanM:b.span,shortSpanM:a.span,disagreement:diff,reason:'indicative-only',reference:'uncalibrated-gps-trailing',qualified:false};return this.result;
 }
}
