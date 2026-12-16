import {auditGaps as previous,publicQuery,PUBLIC_BBOX} from '../banc-r12t-audit/batch.mjs';
export {publicQuery,PUBLIC_BBOX};
export function auditGaps(item,elements){const r=previous(item,elements);return {...r,schema:'R12U-gap-audit-v1'};}
