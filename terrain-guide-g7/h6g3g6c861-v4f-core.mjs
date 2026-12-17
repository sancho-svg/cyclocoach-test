export function readRoles(storage){const raw=storage.getItem('cyclocoach-known-ble-v1');if(!raw)return {heart:null,cadence:null};const v=JSON.parse(raw);if(!v||Object.keys(v).sort().join(',')!=='cadence,heart'||['heart','cadence'].some(k=>v[k]!==null&&(typeof v[k]!=='string'||!v[k]||v[k].length>512))||(v.heart&&v.heart===v.cadence))throw Error('Associations illisibles');return v;}
export function findKnown(devices,id){if(!id)return null;const m=devices.filter(d=>d.id===id&&d.gatt);return m.length===1?m[0]:null;}
const allowedNames=['NetworkError','NotAllowedError','NotFoundError','SecurityError','InvalidStateError','NotSupportedError','AbortError','TypeError','OperationError','Error','UnknownError'];
export const errorType=e=>allowedNames.includes(e?.name)?e.name:'Autre erreur';
// Only a previously authorized object is watched. Never retain radio payload or address.
export async function presence(device,{signal,ms=12000,log=()=>{}}={}){
 if(signal?.aborted)return 'cancelled';
 if(typeof device.watchAdvertisements!=='function')return 'unsupported';
 const controller=new AbortController();let timer,done=false,finish,abort=()=>finish('cancelled');
 const result=new Promise(resolve=>{finish=s=>{if(done)return;done=true;resolve(s);};});
 const onAd=()=>finish('seen');
 device.addEventListener('advertisementreceived',onAd);signal?.addEventListener('abort',abort,{once:true});
 timer=setTimeout(()=>finish('timeout'),ms);if(signal?.aborted)finish('cancelled');
 try{if(!done)Promise.resolve(device.watchAdvertisements({signal:controller.signal})).catch(e=>{if(!done){log('radio_error',errorType(e));finish('error');}});}catch(e){log('radio_error',errorType(e));finish('error');}
 try{return await result;}finally{clearTimeout(timer);device.removeEventListener('advertisementreceived',onAd);signal?.removeEventListener('abort',abort);controller.abort();}
}
export const mayConnect=(result,signal)=>!signal?.aborted&&['seen','unsupported','error','timeout'].includes(result);

import {HeartReader,CadenceReader} from './h6g3g6c861-v4f-readers.mjs';
export const configs={heart:{service:0x180d,characteristic:0x2a37,Reader:HeartReader,unit:'bpm'},cadence:{service:0x1816,characteristic:0x2a5b,Reader:CadenceReader,unit:'tr/min'}};
export const retryDelay=n=>[3000,8000,15000,60000,120000,300000][Math.min(n,5)];
export function wait(ms,signal){return new Promise(resolve=>{if(signal.aborted)return resolve(false);const finish=x=>{clearTimeout(timer);signal.removeEventListener('abort',abort);resolve(x)};const abort=()=>finish(false);const timer=setTimeout(()=>finish(true),ms);signal.addEventListener('abort',abort,{once:true});});}
// All initial GATT handshakes are serialized. A pending native call keeps the lock,
// including after timeout or cancellation, until it actually settles.
export class SerialGate{constructor(){this.tail=Promise.resolve();}run(fn,signal){const p=this.tail.then(()=>signal.aborted?false:fn());this.tail=p.catch(()=>{});return p;}}
export class AutoChannel{
 constructor(kind,{gate,log=()=>{},clock=()=>performance.now(),radio=presence,sleep=wait,timeoutMs=12000}={}){this.kind=kind;this.cfg=configs[kind];this.gate=gate;this.log=log;this.clock=clock;this.radio=radio;this.sleep=sleep;this.timeoutMs=timeoutMs;this.reader=new this.cfg.Reader();this.state='Prêt';this.count=0;this.connections=0;this.device=null;this.char=null;this.packet=null;this.loss=null;this.linked=false;this.first=false;this.stableSince=null;this.localCut=false;}
 emit(event,detail=''){this.log(this.kind,event,detail);}
 clean(){this.linked=false;this.char?.removeEventListener('characteristicvaluechanged',this.packet);this.device?.removeEventListener('gattserverdisconnected',this.loss);try{if(this.device?.gatt?.connected)this.device.gatt.disconnect();}catch{}this.char=null;this.packet=null;this.loss=null;this.reader.reset();this.stableSince=null;}
 view(){const m=this.reader.read(this.clock()),linked=this.linked&&!!this.device?.gatt?.connected;return {state:this.state,linked,valid:linked&&m.valid,value:linked&&m.valid?(this.kind==='heart'?m.bpm:m.rpm):null,detail:linked?m.status:''};}
 cut(){if(!this.view().linked||this.localCut)return false;this.localCut=true;this.linked=false;this.reader.reset();this.state='Coupure locale de test';this.emit('Coupure locale de test');try{this.device.gatt.disconnect();}catch(e){this.emit('Erreur de coupure',errorType(e));}return true;}
 async handshake(device,signal){let phase='Connexion GATT',expired=false,first=false,timer=null;const check=()=>{if(signal.aborted||expired)throw new DOMException('Annulé','AbortError');};this.state='Connexion GATT';this.emit('Début GATT');const t=this.clock();try{check();timer=setTimeout(()=>{expired=true;this.state='Délai dépassé — attente native';this.emit('Délai dépassé',phase);},this.timeoutMs);
 const server=await device.gatt.connect();check();this.emit('GATT établi',Math.round(this.clock()-t)+' ms');phase='Service';const service=await server.getPrimaryService(this.cfg.service);check();phase='Caractéristique';const char=await service.getCharacteristic(this.cfg.characteristic);check();this.char=char;phase='Notifications';this.packet=e=>{if(signal.aborted||expired)return;const m=this.reader.feed(e.target.value,this.clock());if(m.valid){this.count++;if(!first){first=true;this.emit('Première mesure valide');}}};char.addEventListener('characteristicvaluechanged',this.packet);await char.startNotifications();check();if(!device.gatt.connected)throw new DOMException('Liaison perdue','NetworkError');this.linked=true;this.connections++;this.state='Notifications actives';this.emit('Notifications actives');return true;
 }catch(e){if(!signal.aborted){this.state='Échec : '+phase+' — '+errorType(e);this.emit('Échec',phase+' — '+errorType(e));}this.clean();return false;}finally{clearTimeout(timer);}}
 async run(device,signal){this.device=device;this.localCut=false;let retry=0;this.count=0;this.connections=0;if(!device){this.state='Autorisation non retrouvée';this.emit('Autorisation non retrouvée');return;}
 const abort=()=>{this.clean();this.state='Arrêté';};signal.addEventListener('abort',abort,{once:true});try{while(!signal.aborted){this.state='Recherche radio';this.emit('Recherche radio');const p=await this.radio(device,{signal,ms:12000,log:(e,d)=>this.emit(e,d)});this.emit('Résultat radio',p);if(signal.aborted)break;let ok=false;
 if(p==='seen'||p==='unsupported'||p==='error'){this.state='En attente du tour de connexion';this.emit('Méthode',p==='seen'?'après détection radio':'direct de secours');ok=await this.gate.run(()=>this.handshake(device,signal),signal);}
 if(signal.aborted)break;
 if(ok){let lost=false;this.loss=()=>{lost=true;};device.addEventListener('gattserverdisconnected',this.loss);while(!signal.aborted&&!lost&&!this.localCut&&device.gatt.connected){const v=this.view();if(v.valid){if(this.stableSince===null)this.stableSince=this.clock();if(this.clock()-this.stableSince>=30000)retry=0;}else this.stableSince=null;await this.sleep(250,signal);}if(!signal.aborted&&!this.localCut)this.emit('Perte GATT');this.localCut=false;this.clean();}
 if(signal.aborted)break;const delay=retryDelay(retry++);this.state='Nouvelle recherche dans '+delay/1000+' s';this.emit('Attente',delay/1000+' s');await this.sleep(delay,signal);
 }}finally{signal.removeEventListener('abort',abort);this.clean();if(signal.aborted)this.state='Arrêté';}}
}
