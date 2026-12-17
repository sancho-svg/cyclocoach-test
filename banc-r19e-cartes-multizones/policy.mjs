// Port du profil R19D, versionné. Parité testée contre la référence Python.
export const PROFILE='road-exclusion-v3';
const set=s=>new Set(s.split(' '));
const ORDINARY=set('residential tertiary secondary primary unclassified living_street');
const OTHER=set('service cycleway path track');
const ACCESS=set('yes designated permissive');
const HARD=set('asphalt concrete concrete:plates concrete:lanes paved paving_stones sett cobblestone unhewn_cobblestone chipseal bitumen tarmac');
const LOOSE=set('gravel fine_gravel pebblestone ground dirt earth compacted unpaved grass clay stone rock rocky gravel;dirt');
const EXCEPTION=set('gravel fine_gravel pebblestone ground dirt earth compacted stone');
const HAZARD=set('sand mud woodchips ice snow salt metal grass_paver');
const ROUGH=set('bad very_bad horrible very_horrible impassable');
const deny=reason=>[reason,null];
const badAccess=t=>['access','vehicle','bicycle'].some(k=>t[k]!=null&&!ACCESS.has(t[k]));
const conditional=t=>Object.keys(t).some(k=>k.includes(':conditional')||k.startsWith('barrier'));
export function qualify(t,{officialCyclewayConfirmed=false}={}){
 const h=t.highway,cycle=h==='cycleway';
 if(!ORDINARY.has(h)&&!OTHER.has(h))return deny('road-type-excluded');
 if(conditional(t)||badAccess(t))return deny('access-conditional-or-restricted');
 const access=t.bicycle??t.vehicle??t.access;
 if(!ACCESS.has(access)&&!(access==null&&(ORDINARY.has(h)||cycle)))return deny('access-unconfirmed');
 if(t.motorroad!=null&&t.motorroad!=='no'||t.area!=null&&t.area!=='no'||t.construction!=null||t.junction!=null&&t.junction!=='roundabout')return deny('other-road-restriction');
 if(['dismount','no'].includes(t.bicycle)||ROUGH.has(t.smoothness))return deny('rough-or-unsafe');
 if(Object.entries(t).some(([k,v])=>k.startsWith('mtb:scale')&&!['0','0.0','no'].includes(String(v)))||t.mtb==='designated'||t.gravel==='designated'||['mtb','gravel'].includes(t['bicycle:type'])||['mtb','gravel'].includes(t.route))return deny('gravel-mtb-dedicated');
 const s=t.surface;let reason;
 if(HAZARD.has(s))return deny('rough-or-unsafe');
 if(LOOSE.has(s)){
  if(!cycle||!EXCEPTION.has(s))return deny('loose-surface-excluded');reason='cycleway-loose-exception';
 }else if(HARD.has(s))reason='hard-surface-candidate';
 else if(s==null||['','unknown','unspecified'].includes(s)){
  if(!ORDINARY.has(h)&&!cycle)return deny('nonroad-surface-unconfirmed');
  reason=cycle?'cycleway-unknown-candidate':'ordinary-unknown-candidate';
 }else return deny('ambiguous-surface-excluded');
 if(['grade2','grade3','grade4','grade5'].includes(t.tracktype)&&reason!=='cycleway-loose-exception')return deny('loose-track-indicator');
 if(['path','track'].includes(h)&&reason!=='hard-surface-candidate')return deny('nonroad-surface-unconfirmed');
 const raw=t['oneway:bicycle']??t.oneway??(t.junction==='roundabout'?'yes':'no');
 const d=['yes','1','true'].includes(raw)?'forward':raw==='-1'?'reverse':raw==='no'?'both':null;
 if(!d)return deny('direction-unconfirmed');
 if(reason==='ordinary-unknown-candidate')return deny('uncertain-noncycleway-excluded');
 if(reason==='cycleway-unknown-candidate'){
  if(officialCyclewayConfirmed!==true)return deny('uncertain-cycleway-official-proof-missing');
  reason='cycleway-unknown-official-exception';
 }
 return [reason,d];
}
export function nodeSafe(t){return !conditional(t)&&!badAccess(t)&&!['construction','proposed'].includes(t.highway)&&(t.motorroad==null||t.motorroad==='no');}
