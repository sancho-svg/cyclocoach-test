// R4-P20: persistent selection of a verified simulation snapshot. Never activates the application.
import {fingerprint} from '../banc-r4p18/association.mjs';
import {verifyStaged} from '../banc-r4p19/verify-stage.mjs';
const check=(x,m)=>{if(!x)throw Error(m)},copy=structuredClone;
const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join(',')===k.slice().sort().join(',');
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const same=async(a,b)=>await fingerprint(a)===await fingerprint(b);
const token=s=>({revision:s.revision,seal:s.seal});
async function seal(revision,selected){const body={schema:'R4-P20-v1',mode:'simulation',revision,selected,activated:false};return {...body,seal:await fingerprint(body)}}
export function createSelection({mode,port,exclusive}){
 check(mode==='simulation'&&typeof exclusive==='function'&&typeof port?.read==='function'&&typeof port?.cas==='function','Port fictif requis');
 async function read(){const s=await port.read();check(exact(s,['schema','mode','revision','selected','activated','seal'])&&s.schema==='R4-P20-v1'&&s.mode===mode&&s.activated===false&&Number.isSafeInteger(s.revision)&&s.revision>=0&&s.revision<=10000&&hash(s.seal),'Sélection incompatible');check(s.revision===0?s.selected===null:exact(s.selected,['id','proofHash','reason'])&&uuid(s.selected.id)&&hash(s.selected.proofHash)&&typeof s.selected.reason==='string'&&s.selected.reason.trim().length>0&&s.selected.reason.length<=300,'Référence invalide');check(await same(s,await seal(s.revision,s.selected)),'Empreinte invalide');return s}
 async function checked(expected){check(exact(expected,['revision','seal']),'Ancre indépendante requise');const s=await read();check(await same(token(s),expected),'Ancre périmée');return s}
 async function initialize(){return exclusive(async()=>{check(await port.read()===null,'Sélection déjà initialisée');const s=await seal(0,null);check(await port.cas(null,s)===true,'Création concurrente');return token(s)})}
 async function select({expected,reviewed,confirmed,reason,args,abort=false}){const e=copy(expected),p=copy(reviewed);check(confirmed===true&&typeof reason==='string'&&reason.trim().length>0&&reason.length<=300,'Confirmation motivée requise');return exclusive(async()=>{const s=await checked(e);const v=await verifyStaged(args);check(await same(v,p)&&v.mode===mode&&v.activationAuthorized===false,'Preuve périmée ou étrangère');check(s.selected?.id!==v.id||s.selected?.proofHash!==v.proofHash,'Sélection déjà présente');check(s.revision<10000,'Limite atteinte');const next=await seal(s.revision+1,{id:v.id,proofHash:v.proofHash,reason});check(await port.cas(s,next,{abort})===true,'Écriture non confirmée');return token(next)})}
 async function verify({expected,args}){const e=copy(expected);return exclusive(async()=>{const s=await checked(e);if(!s.selected)return {token:token(s),selected:null,activated:false};check(args?.id===s.selected.id,'Destination étrangère');const v=await verifyStaged(args);check(v.proofHash===s.selected.proofHash&&await same(await read(),s),'Sélection ou preuve modifiée');return {token:token(s),selected:copy(s.selected),proof:v,activated:false,phaseAttributionAuthorized:false,learningEligible:false}})}
 return Object.freeze({initialize,select,verify});
}
