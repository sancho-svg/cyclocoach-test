import {mountMap as previous,profileDiagnostic as oldDiagnostic} from './h6g3g53e-map.mjs';
import {attachRepeatLayer} from './h6g3g6b-connect.mjs';
export function mountMap(host,L,entry,onStatus,options){const base=previous(host,L,entry,onStatus,options);try{const layer=attachRepeatLayer(host,L,base,entry.route);return {...base,repetitions:layer.diagnostic,destroy(){try{layer.destroy();}finally{base.destroy();}}};}catch(e){base.destroy();throw e;}}
export function profileDiagnostic(instance){return {...oldDiagnostic(instance),repetitions:instance.repetitions};}
