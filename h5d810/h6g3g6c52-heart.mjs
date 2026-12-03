// HRS pilot: volatile readings only; no storage, network, voice or sensor control writes.
export function decodeHeart(v){
 if(!(v instanceof DataView)||v.byteLength<2)throw Error('Trame HRS absente');
 const f=v.getUint8(0);if(f&224)throw Error('Drapeaux HRS réservés');
 let p=1+(f&1?2:1);if(v.byteLength<p)throw Error('FC tronquée');
 const bpm=f&1?v.getUint16(1,true):v.getUint8(1),contact=f&4?Boolean(f&2):null;
 if(f&8)p+=2;if(v.byteLength<p)throw Error('Énergie tronquée');
 const remaining=v.byteLength-p;
 if(f&16?remaining<2||remaining%2!==0:remaining!==0)throw Error('Longueur HRS invalide');
 return {bpm,contact}; // optional energy/RR are structurally checked but never retained
}
export class HeartReader{
 constructor(){this.reset();}
 reset(){this.bpm=null;this.at=null;this.status='attente de mesure';}
 feed(v,now){this.bpm=null;try{if(!Number.isFinite(now)||(this.at!==null&&now<this.at))throw Error('horloge');this.at=now;const x=decodeHeart(v);if(x.contact===false)this.status='contact insuffisant';else if(x.bpm<25||x.bpm>250)this.status='mesure hors plage du pilote';else{this.bpm=x.bpm;this.status='mesurée';}}catch{this.reset();this.status='trame ou horloge invalide';}return this.read(now);}
 read(now){if(!Number.isFinite(now)||(this.at!==null&&now<this.at))return {bpm:null,valid:false,status:'horloge invalide'};if(this.at!==null&&now-this.at>5000)return {bpm:null,valid:false,status:'signal perdu'};return {bpm:this.bpm,valid:this.bpm!==null,status:this.status};}
}
export class BluetoothHeart{
 constructor({bluetooth=globalThis.navigator?.bluetooth,onState=()=>{},clock=()=>performance.now()}={}){this.bluetooth=bluetooth;this.onState=onState;this.clock=clock;this.reader=new HeartReader();this.device=null;this.characteristic=null;this.busy=false;this.generation=0;this.onPacket=e=>{if(e.target===this.characteristic&&this.device?.gatt?.connected)this.onState(this.reader.feed(e.target.value,this.clock()));};this.onDisconnect=e=>{if(e.target===this.device)this.disconnect();};}
 async connect(){if(this.busy||this.device)throw Error('Connexion déjà active ou en cours');if(!this.bluetooth)throw Error('Web Bluetooth indisponible');this.busy=true;const g=++this.generation;const check=()=>{if(g!==this.generation)throw Error('Connexion annulée');};let d;try{d=await this.bluetooth.requestDevice({filters:[{services:[0x180d]}]});check();this.device=d;d.addEventListener('gattserverdisconnected',this.onDisconnect);const server=await d.gatt.connect();check();const service=await server.getPrimaryService(0x180d);check();const c=await service.getCharacteristic(0x2a37);check();this.characteristic=c;c.addEventListener('characteristicvaluechanged',this.onPacket);await c.startNotifications();check();this.onState(this.reader.read(this.clock()));return d.name||'Ceinture HRS';}catch(e){if(g===this.generation)this.disconnect();else if(d?.gatt?.connected)d.gatt.disconnect();throw e;}finally{this.busy=false;}}
 disconnect(){++this.generation;const c=this.characteristic,d=this.device;this.characteristic=null;this.device=null;c?.removeEventListener('characteristicvaluechanged',this.onPacket);d?.removeEventListener('gattserverdisconnected',this.onDisconnect);if(d?.gatt?.connected)d.gatt.disconnect();this.reader.reset();this.onState({bpm:null,valid:false,status:'déconnecté'});}
 read(){return this.reader.read(this.clock());}
}
