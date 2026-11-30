import {indoorPair} from './dedup.mjs';
export function validateLinks(value){if(!Array.isArray(value))throw Error('Rapprochements invalides');const used=new Set();for(const p of value){if(!p||typeof p.keep!=='string'||typeof p.other!=='string'||p.keep===p.other||used.has(p.keep)||used.has(p.other))throw Error('Rapprochements invalides');used.add(p.keep);used.add(p.other);}return value;}
export function activeLinks(rows,links){const byId=new Map(rows.map(r=>[r.id,r]));return validateLinks(links).filter(p=>byId.has(p.keep)&&byId.has(p.other)&&indoorPair(byId.get(p.keep),byId.get(p.other)));}
export function effectiveRows(rows,links){const excluded=new Set(activeLinks(rows,links).map(p=>p.other));return rows.filter(r=>!excluded.has(r.id));}
export function addLink(rows,links,keep,other){const next=[...activeLinks(rows,links),{keep,other}];validateLinks(next);if(activeLinks(rows,next).length!==next.length)throw Error('Séances incompatibles');return next;}
