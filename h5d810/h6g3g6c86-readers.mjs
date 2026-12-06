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
