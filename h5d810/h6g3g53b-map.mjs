import {mountMap as baseMount,climbDiagnostic} from './h6g3g53a-map.mjs';
import {attachProfile,safeChart} from './h6g3g53b-profile.mjs';
export function mountMap(host,L,entry,onStatus,options){const base=baseMount(host,L,entry,onStatus,options);try{const extra=attachProfile(host,base.data,base.climbs);return {...base,profileChart:extra.model,destroy(){extra.destroy();base.destroy();}};}catch(e){base.destroy();throw Error('Profil enrichi : '+(e?.message??e));}}
export function profileDiagnostic(instance){return {...climbDiagnostic(instance),profilInteractif:safeChart(instance.profileChart)};}
