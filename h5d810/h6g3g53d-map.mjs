import {mountMap as previous,profileDiagnostic as oldDiagnostic} from './h6g3g53c-map.mjs';
import {attachKilometres} from './h6g3g53d-km.mjs';
export function mountMap(host,L,entry,onStatus,options){const base=previous(host,L,entry,onStatus,options);try{const km=attachKilometres(host,L,base);return {...base,kilometres:km.diagnostic,destroy(){try{km.destroy();}finally{base.destroy();}}};}catch(e){base.destroy();throw e;}}
export function profileDiagnostic(instance){return {...oldDiagnostic(instance),repèresKilométriques:instance.kilometres};}
