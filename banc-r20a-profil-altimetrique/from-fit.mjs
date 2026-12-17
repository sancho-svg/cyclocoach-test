import {readFIT,records} from '../fit.mjs';
import {buildProfile} from './profile.mjs';
// Private caller may load an original FIT; no network or publication, no mutation.
export function fitCandidate(buffer){const r=records(readFIT(buffer));let prev=null;const points=r.map(x=>{const breakBefore=prev===null||!Number.isFinite(x.time)||!Number.isFinite(prev)||x.time<=prev||x.time-prev>4;prev=x.time;return {lat:x.lat,lon:x.lon,alt:x.alt,breakBefore};});return buildProfile(points,{source:'historical-fit'});}
