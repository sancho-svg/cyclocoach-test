// R4-P12 test harness: exact fingerprint helper from P2, no production catalogue.
const check=(x,m)=>{if(!x)throw Error(m)};
function canonical(x){if(x===null||typeof x==='string'||typeof x==='boolean'||Number.isFinite(x))return JSON.stringify(x);if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';check(x&&Object.getPrototypeOf(x)===Object.prototype,'Valeur non canonique');return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}'}
async function bytesHash(b){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('')}
export const fingerprint=x=>bytesHash(new TextEncoder().encode(canonical(x)));
