import {CadenceReader,HeartReader} from './h6g3g6c861-readers.mjs';
export const DELAYS=[3000,8000,15000];
const config={cadence:[0x1816,0x2a5b,CadenceReader],heart:[0x180d,0x2a37,HeartReader]};
// One native operation per channel. A timed-out native promise is not assumed cancelled.
export class Channel {
 constructor(kind,{bluetooth=globalThis.navigator?.bluetooth,allowed=()=>true,acceptDevice=()=>true,emit=()=>{},clock=()=>performance.now(),later=(fn,ms)=>globalThis.setTimeout(fn,ms),cancel=id=>globalThis.clearTimeout(id)}={}){
  if(!config[kind])throw Error('Capteur inconnu');this.kind=kind;this.cfg=config[kind];this.bluetooth=bluetooth;this.allowed=allowed;this.acceptDevice=acceptDevice;this.emit=emit;this.clock=clock;this.later=later;this.cancel=cancel;this.reader=new this.cfg[2]();this.device=null;this.char=null;this.busy=false;this.choosing=false;this.connected=false;this.auto=0;this.epoch=0;this.retry=null;this.timeout=null;this.enabled=false;this.reason='Non connecté';this.lastFailure='';this.lossHandler=null;this.packetHandler=null;this.seen=false;
 }
 event(type){this.emit(this.kind,type);}
 clearRetry(){if(this.retry!==null)this.cancel(this.retry);this.retry=null;}
 cleanup(){const d=this.device;this.char?.removeEventListener('characteristicvaluechanged',this.packetHandler);d?.removeEventListener('gattserverdisconnected',this.lossHandler);this.char=null;this.packetHandler=null;this.lossHandler=null;this.connected=false;this.reader.reset();this.seen=false;try{if(d?.gatt?.connected)d.gatt.disconnect();}catch{this.event('cleanup_error');}}
 stop(reason='Déconnexion volontaire'){this.enabled=false;this.epoch++;this.clearRetry();if(this.timeout!==null)this.cancel(this.timeout);this.timeout=null;this.cleanup();this.reason=reason;this.event('stopped');}
 view(){const m=this.reader.read(this.clock());const linked=this.connected&&this.device?.gatt?.connected;return {busy:this.busy,choosing:this.choosing,known:!!this.device,pending:this.retry!==null,auto:this.auto,reason:this.reason,state:this.busy?'connecting':!linked?'disconnected':m.valid?'valid':'waiting',measurement:linked&&m.valid?m:null,detail:[linked?m.status:'',this.lastFailure].filter(Boolean).join(' · ')};}
 schedule(){this.clearRetry();if(!this.enabled||!this.allowed()||!this.device||this.busy||this.auto>=DELAYS.length)return;this.reason='Reconnexion programmée';this.retry=this.later(()=>{this.retry=null;if(this.enabled&&this.allowed()&&!this.busy&&!this.connected)this.connect(false,true);},DELAYS[this.auto]);}
 loss(type='loss'){if(!this.connected)return;this.epoch++;this.cleanup();this.reason=type==='local_cut'?'Coupure locale de test':'Liaison GATT perdue';this.event(type);this.schedule();}
 cut(){if(this.busy||!this.connected||!this.allowed())return false;this.loss('local_cut');return true;}
 async connect(choose=false,automatic=false){
  if(!this.allowed()||this.busy||this.connected||(!choose&&!this.device))return false;
  if(automatic&&(!this.enabled||this.auto>=DELAYS.length))return false;
  this.clearRetry();if(!automatic){this.auto=0;this.enabled=true;}else this.auto++;
  this.busy=true;const e=++this.epoch;let timed=false,ok=false,selected=!choose,phase=choose?'Sélecteur Bluetooth':'Préparation';this.lastFailure='';const check=()=>{if(e!==this.epoch||timed||!this.allowed())throw Error('Connexion annulée');};
  try{
   if(choose){this.choosing=true;this.reason='Sélection du capteur';this.event('chooser');const d=await this.bluetooth.requestDevice({filters:[{services:[this.cfg[0]]}]});this.choosing=false;if(e!==this.epoch||timed)throw Error('Connexion annulée');if(!this.acceptDevice(d))throw Error('Capteur déjà utilisé par autre canal');this.cleanup();this.device=d;selected=true;phase='Retour du sélecteur';}
   check();if(!this.device?.gatt)throw Error('GATT indisponible');this.reason='Connexion en cours';this.event(automatic?'auto_attempt':'manual_attempt');
   phase='Temporisateur de sécurité';this.timeout=this.later(()=>{timed=true;this.reason='Délai dépassé ; attente de fin de la demande native';this.event('timeout');this.cleanup();},12000);
   phase='Préparation GATT';const d=this.device;this.lossHandler=()=>{if(e!==this.epoch)return;if(this.connected)this.loss();else if(this.busy){timed=true;this.reason='Liaison perdue pendant la connexion';}};d.addEventListener('gattserverdisconnected',this.lossHandler);
   phase='Connexion GATT';const server=await d.gatt.connect();check();phase='Service';const service=await server.getPrimaryService(this.cfg[0]);check();phase='Caractéristique';const c=await service.getCharacteristic(this.cfg[1]);check();this.char=c;phase='Notifications';
   this.packetHandler=ev=>{if(e!==this.epoch||timed||ev.target!==this.char||!d.gatt.connected||!this.allowed())return;const m=this.reader.feed(ev.target.value,this.clock());if(m.valid&&!this.seen){this.seen=true;this.event('first_valid');}};c.addEventListener('characteristicvaluechanged',this.packetHandler);await c.startNotifications();check();if(!d.gatt.connected)throw Error('GATT perdu');this.connected=true;this.reason='Notifications actives';ok=true;this.event('subscribed');
  }catch(err){const names=['Error','AbortError','TypeError','NetworkError','NotAllowedError','NotFoundError','SecurityError','InvalidStateError','NotSupportedError','OperationError','UnknownError'];this.lastFailure=`Dernier échec : ${phase} — ${names.includes(err?.name)?err.name:'Autre erreur'}`;this.cleanup();if(e===this.epoch){this.reason=timed?'Demande échouée ou expirée':'Connexion ou sélection échouée';this.event(!selected?'chooser_failed':'failed');if(!selected)this.enabled=false;}}
  finally{if(this.timeout!==null)this.cancel(this.timeout);this.timeout=null;this.busy=false;this.choosing=false;if(!ok&&e===this.epoch)this.schedule();this.event('settled');}
  return ok;
 }
}
