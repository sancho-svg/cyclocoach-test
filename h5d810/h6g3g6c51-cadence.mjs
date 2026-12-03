// CycloCoach AI G6.C5.1 — integrated CSC pilot; no network or persistent storage.
export function decodeCSC(view) {
  if (!(view instanceof DataView) || view.byteLength < 1) throw Error('Trame CSC absente');
  const flags=view.getUint8(0), wheel=Boolean(flags&1), crank=Boolean(flags&2);
  if ((flags&252)||(!wheel&&!crank)||view.byteLength!==1+(wheel?6:0)+(crank?4:0)) throw Error('Trame CSC invalide');
  const offset=1+(wheel?6:0);
  return crank?{rev:view.getUint16(offset,true),ticks:view.getUint16(offset+2,true)}:null;
}
export class CadenceReader {
  constructor(){this.reset();}
  reset(){this.last=null;this.packetAt=null;this.eventAt=null;this.rpm=null;this.status='attente';}
  feed(view, now){
    let x;try{x=decodeCSC(view);}catch{this.reset();this.status='invalide';return this.read(now);}
    if (!x || !Number.isFinite(now)){this.reset();this.status='sans cadence';return this.read(now);}
    if(this.packetAt!==null&&(now<=this.packetAt||now-this.packetAt>5000)){this.reset();}
    this.packetAt=now;
    if(!this.last){this.last=x;this.eventAt=now;return this.read(now);}
    const dr=(x.rev-this.last.rev+65536)%65536,dt=(x.ticks-this.last.ticks+65536)%65536;
    if(!dr&&!dt)return this.read(now);
    const elapsed=now-this.eventAt;
    this.last=x;this.eventAt=now;
    const rpm=dr*61440/dt;
    // Reject ambiguous wraps after long stops, counter resets and implausible event intervals.
    if(!dr||!dt||elapsed>5000||dt/1.024>elapsed+2000||rpm<15||rpm>220){this.rpm=null;this.status='invalide';return this.read(now);}
    this.rpm=rpm;this.status='mesurée';return this.read(now);
  }
  read(now){
    if(!Number.isFinite(now)||(this.packetAt!==null&&now<this.packetAt))return {rpm:null,valid:false,status:'horloge invalide'};
    if(this.packetAt===null)return {rpm:null,valid:false,status:this.status};
    if(now-this.packetAt>3500)return {rpm:null,valid:false,status:'signal perdu'};
    if(now-this.eventAt>3500)return {rpm:null,valid:false,status:'aucun tour récent'};
    if(this.rpm===null)return {rpm:null,valid:false,status:this.status};
    return {rpm:this.rpm,valid:true,status:'mesurée'};
  }
}
export class AdviceGate {
  constructor(){this.lastAdvice=-Infinity;this.clear();}
  clear(){this.since=null;this.direction=null;this.last=null;this.sent=false;this.target=null;}
  // Sport and navigation context MUST be supplied by the actual navigation controller.
  step({now,measurement,low,high,moving,slope,canHarder=false,priorityBusy=true,source}){
    const eligible=source==='ble'||source==='simulation';
    if(!eligible||!Number.isFinite(now)||!measurement?.valid||!Number.isFinite(measurement.rpm)||measurement.rpm<=0||moving!==true||!Number.isFinite(slope)||slope<0||!Number.isFinite(low)||!Number.isFinite(high)||low<=0||high<low){this.clear();return null;}
    const dir=measurement.rpm<=low-3?'easier':measurement.rpm>=high+3&&canHarder===true?'harder':null;
    if(!dir){this.clear();return null;}
    const target=`${source}/${low}/${high}`;
    if(this.direction!==dir||this.target!==target||this.last===null||now<this.last||now-this.last>3000){this.clear();this.direction=dir;this.since=now;this.target=target;}
    this.last=now;
    if(this.sent||now-this.since<30000||now-this.lastAdvice<120000||priorityBusy!==false)return null;
    this.sent=true;this.lastAdvice=now;
    return {direction:dir,text:dir==='easier'?'Rajoute une dent.':'Enlève une dent.',source};
  }
}
export class BluetoothCadence {
  constructor({bluetooth=globalThis.navigator?.bluetooth,onState=()=>{},clock=()=>performance.now()}={}){this.bluetooth=bluetooth;this.onState=onState;this.clock=clock;this.reader=new CadenceReader();this.device=null;this.characteristic=null;this.busy=false;this.generation=0;this.onPacket=e=>{if(e.target===this.characteristic&&this.device?.gatt?.connected)this.onState(this.reader.feed(e.target.value,this.clock()));};this.onDisconnect=()=>this.disconnect();}
  async connect(){
    if(this.busy||this.device)throw Error('Connexion déjà active ou en cours');
    if(!this.bluetooth)throw Error('Web Bluetooth indisponible');
    this.busy=true;const g=++this.generation;
    const check=()=>{if(g!==this.generation)throw Error('Connexion annulée');};
    let d;
    try{d=await this.bluetooth.requestDevice({filters:[{services:[0x1816]}]});check();this.device=d;d.addEventListener('gattserverdisconnected',this.onDisconnect);const server=await d.gatt.connect();check();const service=await server.getPrimaryService(0x1816);check();const c=await service.getCharacteristic(0x2a5b);check();this.characteristic=c;c.addEventListener('characteristicvaluechanged',this.onPacket);await c.startNotifications();check();this.onState(this.reader.read(this.clock()));return d.name||'Capteur CSC';}
    catch(e){if(g===this.generation)this.disconnect();else if(d?.gatt?.connected)d.gatt.disconnect();throw e;}
    finally{this.busy=false;}
  }
  disconnect(){++this.generation;const c=this.characteristic,d=this.device;this.characteristic=null;this.device=null;c?.removeEventListener('characteristicvaluechanged',this.onPacket);d?.removeEventListener('gattserverdisconnected',this.onDisconnect);if(d?.gatt?.connected)d.gatt.disconnect();this.reader.reset();this.onState({rpm:null,valid:false,status:'déconnecté'});}
  read(){return this.reader.read(this.clock());}
}
