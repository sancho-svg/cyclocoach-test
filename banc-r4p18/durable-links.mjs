// R4-P12: simulation only. Atomic port contract, no real migration or data activation.
import {createLinkRegistry} from './registry.mjs';
import {fingerprint} from './association.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join(',')===k.slice().sort().join(',');
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const copy=structuredClone;
export const makeToken=s=>({revision:s.revision,head:s.head,seal:s.seal});
async function seal(revision,archive){const s={schema:'R4-P12-v1',mode:'simulation',revision,head:archive.head,catalogHead:archive.catalogHead,archive};return {...s,seal:await fingerprint(s)}}
export function createDurableLinks({mode,catalog,port}){
 check(mode==='simulation'&&hash(catalog?.head)&&typeof port?.read==='function'&&typeof port?.cas==='function','Port fictif requis');
 async function validate(s){check(exact(s,['schema','mode','revision','head','catalogHead','archive','seal'])&&s.schema==='R4-P12-v1'&&s.mode===mode&&s.catalogHead===catalog.head&&Number.isSafeInteger(s.revision)&&s.revision>=0&&s.archive?.events?.length===s.revision&&s.archive?.head===s.head&&hash(s.seal),'Instantané incompatible');const {seal:stored,...body}=s;check(await fingerprint(body)===stored,'Empreinte invalide');const reg=await createLinkRegistry(catalog,{mode,archive:s.archive,trustedHead:s.head});return reg;}
 async function read(){const s=await port.read();check(s!==null,'Registre absent');await validate(s);return copy(s)}
 async function initialize(){check(await port.read()===null,'Registre déjà présent');const reg=await createLinkRegistry(catalog,{mode});const s=await seal(0,reg.export());check(await port.cas(null,s)===true,'Création concurrente');return makeToken(s)}
 async function append(action,expected,{abort=false}={}){check(exact(expected,['revision','head','seal']),'Ancre indépendante requise');const s=await read();check(await fingerprint(expected)===await fingerprint(makeToken(s)),'Ancre périmée');const reg=await validate(s);await reg.append(copy(action),s.head);const next=await seal(s.revision+1,reg.export());check(await port.cas(s,next,{abort})===true,'Transaction non confirmée');return makeToken(next)}
 async function verify(expected){check(exact(expected,['revision','head','seal']),'Ancre indépendante requise');const s=await read();check(await fingerprint(expected)===await fingerprint(makeToken(s)),'Ancre non concordante');const r=await validate(s);return {mode,token:makeToken(s),links:r.links(),archive:r.export(),officialScore:null,learningEligible:false,activated:false}}
 return Object.freeze({initialize,append,verify});
}
