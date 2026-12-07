import {Channel} from './h6g3g6c861-v3-ble.mjs';
export const KEY='cyclocoach-known-ble-v1';
export const KINDS=['cadence','heart'];
export function readRoles(storage){const raw=storage.getItem(KEY);if(raw===null)return {cadence:null,heart:null};const x=JSON.parse(raw);if(!x||Object.keys(x).sort().join(',')!=='cadence,heart'||KINDS.some(k=>x[k]!==null&&(typeof x[k]!=='string'||!x[k]||x[k].length>512))||(x.cadence&&x.cadence===x.heart))throw Error('Associations locales invalides ; conservées sans écrasement');return x;}
export function remember(storage,kind,id){if(!KINDS.includes(kind)||typeof id!=='string'||!id||id.length>512)throw Error('Identité invalide');const x=readRoles(storage);if(KINDS.some(k=>k!==kind&&x[k]===id))throw Error('Capteur déjà associé à un autre rôle');x[kind]=id;storage.setItem(KEY,JSON.stringify(x));return readRoles(storage);}
export function forgetRole(storage,kind){if(!KINDS.includes(kind))throw Error("Rôle invalide");const x=readRoles(storage);x[kind]=null;storage.setItem(KEY,JSON.stringify(x));return readRoles(storage);}
export async function resolveRoles(bluetooth,roles){if(typeof bluetooth?.getDevices!=='function')return {status:'unsupported',devices:{}};try{const list=await bluetooth.getDevices();if(!Array.isArray(list))throw Error('Liste invalide');const devices={};for(const k of KINDS){const matches=list.filter(d=>roles[k]&&d.id===roles[k]&&d.gatt);if(matches.length===1)devices[k]=matches[0];}return {status:'ok',devices};}catch{return {status:'failed',devices:{}};}}
// Rapid retry budget remains bounded; low-frequency standby while the visible session is explicitly active.
export class KnownChannel extends Channel{
 constructor(...args){super(...args);this.stableSince=null;this.slowCount=0;}
 tick(){const v=this.view(),now=this.clock();if(v.state!=='valid'){this.stableSince=null;return;}if(this.stableSince===null)this.stableSince=now;if(now-this.stableSince>=30000&&(this.auto||this.slowCount)){this.auto=0;this.slowCount=0;this.event('budget_rearmed');}}
 loss(type){this.stableSince=null;super.loss(type);}
 stop(reason){this.stableSince=null;this.slowCount=0;super.stop(reason);}
 schedule(){if(this.auto<3){super.schedule();return;}this.clearRetry();if(!this.enabled||!this.allowed()||!this.device||this.busy)return;const delay=this.slowCount===0?60000:this.slowCount===1?120000:300000;this.reason='Attente économique ; capteur indisponible';this.retry=this.later(()=>{this.retry=null;if(!this.enabled||!this.allowed()||this.busy||this.connected)return;this.slowCount++;this.auto=2;this.event('standby_attempt');this.connect(false,true);},delay);}
 async startKnown(device){if(!this.allowed()||this.busy||this.connected||!device||!this.acceptDevice(device))return false;this.device=device;this.enabled=true;this.auto=0;this.slowCount=0;this.event('known_attempt');return this.connect(false,true);}
}
