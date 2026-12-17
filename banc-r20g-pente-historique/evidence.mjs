// Audit only. A 200 m trailing trend and a local grade describe different terrain.
import {bandOf} from '../terrain-guide-g9/range.mjs';
function valid(g,t){
 return g!=null&&g.time===t&&g.qualified===false&&g.target===null&&g.productionApproved===false&&
    bandOf(g.grade40)!==null&&bandOf(g.grade100)!==null;
}
export function inspectEvidence({time,history,road,trend}={}){
 const safe={qualified:false,target:null,productionApproved:false,voiceAllowed:false,navigationAuthorized:false};
 if(!Number.isFinite(time)||time<0)return {...safe,local:'none',trend:'none'};
 const h=valid(history,time)&&history.reason==='historical-candidate'&&Number.isInteger(history.count)&&history.count>=2;
 const r=valid(road,time)&&road.source==='cartographic-unreviewed';
 let local=h?'history-only':r?'map-only':'none';
 if(h&&r){
  const oneBand=new Set([history.grade40,history.grade100,road.grade40,road.grade100].map(bandOf)).size===1;
  local=oneBand&&Math.abs(history.grade40-road.grade40)<=1&&Math.abs(history.grade100-road.grade100)<=1?'concordant':'disagreement';
 }
 const trailing=trend?.qualified===false&&trend.reason==='indicative-only'&&trend.time<=time&&time-trend.time<=.75&&
   Number.isFinite(trend.time)&&trend.spanM>=200&&trend.spanM<=235&&Number.isFinite(trend.spanM)&&bandOf(trend.value)!==null;
 return {...safe,local,trend:trailing?'trailing-only':'none'};
}
