// A02: one delivery queue, historical regulation determines eligibility.
// Side and raw cadence are checked separately: a tolerance return cancels a stale correction.
export function createRegulationBridge(range){
 let state=null;
 const finite=Number.isFinite;
 const rawSide=(target,c)=>{const z=range.zone(target,c);return z==='hors basse'?'basse':z==='hors haute'?'haute':null;};
 function validGear(s,st){const h=s.ble.sources.heart,c=st.gear;
 return !!(c&&s.at-c.at<=1000&&h.status==='confirmed'&&finite(h.value)&&h.value>=40&&s.at-h.sourceAt<=1000&&h.value<c.effortCeiling-5&&c.safe&&c.phase==='stable'&&c.fatigue==='faible'&&c.shiftPossible===true);}
 function input(base,s){const st=state,c=s.ble.sources.cadence,g=s.gps;
  const valid=!!(st&&s.lifecycle==='active'&&s.context.safe&&s.route.certain&&s.route.revision===st.rev&&g.generation===st.gpsGen&&c.generation===st.cadGen&&g.position&&finite(g.speed)&&g.speed>=5&&finite(c.value)&&c.value>0&&s.at-g.sourceAt<=1000&&s.at-c.sourceAt<=1000&&s.at-st.at<=1000&&st.last.range&&st.last.mean!==null);
  const gear=valid&&validGear(s,st)&&(!st.episode||Math.abs(g.speed-st.episode.speed)<=3&&Math.abs(st.last.rawSlope-st.episode.slope)<=1);const side=valid?rawSide(st.last.range,c.value):null;
  return {...base,functions:{...base.functions,gradeTargets:valid,cadenceCorrection:valid,gearCorrection:!!gear},target:valid?st.last.range:null,motion:valid?'Pédalage':null,gearContextOK:!!gear,direction:side,gearId:st?.serial??null,recoveryId:st?.serial??null,regulation:valid?{...st,rawSide:side,rawIdeal:range.zone(st.last.range,c.value)==='idéale',gearOK:!!gear}:null};
 }
 function policy(m,s,playing){const r=s.regulation;if(!r||m.regEpoch!==r.epoch||m.regKey!==r.last.key)return false;
  const match=q=>q.type===m.type&&q.key===m.regKey&&q.t===m.regT&&q.text===m.text&&(q.episode??null)===m.regEpisode;
  if(!playing&&(!r.pending.some(match)||s.t-m.t>10||s.t-m.regT>10))return false;
  if(m.type==='cadence')return m.text===range.wording(r.last.range)&&r.rawSide===m.direction&&r.last.direction===m.direction;
  if(m.type==='braquet')return r.gearOK&&r.rawSide===m.direction&&r.last.direction===m.direction&&r.episode?.id===m.regEpisode&&r.episode.gearAllowed&&!r.episode.improving;
  if(m.type==='confirmation')return r.rawIdeal&&r.last.zone==='idéale'&&r.episode?.id===m.regEpisode;
  return false;
 }
 return {set:s=>{state=s;},input,policy};
}
