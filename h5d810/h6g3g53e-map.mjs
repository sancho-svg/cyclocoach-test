import {mountMap as previous,profileDiagnostic as oldDiagnostic} from './h6g3g53d-map.mjs';
import {attachPhases} from './h6g3g53e-phases.mjs';
export function mountMap(host,L,entry,onStatus,options){const base=previous(host,L,entry,onStatus,options);try{const phases=attachPhases(host,L,base,entry.phaseSource);return {...base,phases:phases.diagnostic,destroy(){try{phases.destroy();}finally{base.destroy();}}};}catch(e){base.destroy();throw e;}}
export function profileDiagnostic(instance){return {...oldDiagnostic(instance),phasesSportives:instance.phases};}
