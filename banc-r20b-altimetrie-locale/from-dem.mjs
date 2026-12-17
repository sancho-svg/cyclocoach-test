import {buildProfile} from '../banc-r20a-profil-altimetrique/profile.mjs';
const reasons=new Set(['candidate-terrain-height','ground-unconfirmed','nodata-or-uncovered','overlapping-tiles-unreviewed']);
const finite=Number.isFinite;
// Bind only candidates (never a trusted production elevation or proof). A source hash identifies input bytes, not a signature.
export function demCandidate(payload){
 if(!payload||payload.schema!=='candidate-terrain-profile-v1'||payload.source!=='cartographic-unreviewed'||payload.verticalToleranceM!==null||payload.productionApproved!==false||payload.target!==null||!Array.isArray(payload.metadata)||!Array.isArray(payload.points)||payload.points.length<2||payload.points.length>20000)throw Error('invalid-dem-candidate');
 const hashes=new Set();let source=null;
 for(const m of payload.metadata){if(!m||typeof m.sha256!=='string'||!/^[a-f0-9]{64}$/.test(m.sha256)||hashes.has(m.sha256)||m.unit!=='m'||typeof m.vertical_reference!=='string'||!m.vertical_reference.trim()||typeof m.product!=='string'||!m.product.trim()||typeof m.publisher!=='string'||!m.publisher.trim()||typeof m.version!=='string'||!m.version.trim()||typeof m.license!=='string'||!m.license.trim()||typeof m.source_url!=='string'||!m.source_url.startsWith('https://'))throw Error('invalid-dem-provenance');const key=JSON.stringify([m.publisher,m.product,m.version,m.vertical_reference,m.unit]);if(source&&source!==key)throw Error('incompatible-dem-provenance');source=key;hashes.add(m.sha256);}
 if(!hashes.size||hashes.size>128)throw Error('dem-source-count');
 const points=payload.points.map(p=>{if(!p||!finite(p.lat)||Math.abs(p.lat)>90||!finite(p.lon)||Math.abs(p.lon)>180||!reasons.has(p.terrainReason)||typeof p.breakBefore!=='boolean')throw Error('invalid-dem-point');if(p.terrainReason==='candidate-terrain-height'){if(!finite(p.alt)||p.alt< -1000||p.alt>10000||!hashes.has(p.sourceHash))throw Error('unbound-dem-height');}else if(p.alt!==null||p.sourceHash!==null||p.breakBefore!==true)throw Error('unexpected-dem-height');return {lat:p.lat,lon:p.lon,alt:p.alt,breakBefore:p.breakBefore};});
 return buildProfile(points,{source:'cartographic-unreviewed'});
}
