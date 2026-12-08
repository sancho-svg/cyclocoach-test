// No raw readings, identifiers or network access.
export class ScreenHold {
 constructor({request,visible,log=()=>{},clock=()=>performance.now()}){Object.assign(this,{request,visible,log,clock});this.active=false;this.pending=false;this.lock=null;this.next=0;this.generation=0;this.state=request?'Inactif':'Non pris en charge';}
 get held(){return !!this.lock&&!this.lock.released;}
 start(){this.active=true;this.generation++;this.next=0;return this.tick();}
 async tick(){if(!this.active||!this.visible()||!this.request||this.pending||this.held||this.clock()<this.next)return;this.pending=true;const g=this.generation;this.state='Demande en cours';try{const lock=await this.request();if(!this.active||g!==this.generation||!this.visible()){await lock.release();return;}if(lock.released){this.state='Libéré par le système';this.next=this.clock()+30000;return;}this.lock=lock;this.state='Actif';this.log('Écran','Maintien accordé');lock.addEventListener('release',()=>{if(this.lock!==lock)return;this.lock=null;this.state=this.active?'Libéré par le système':'Inactif';this.next=this.clock()+30000;this.log('Écran','Maintien libéré par le système');},{once:true});}catch(e){if(this.active&&g===this.generation){this.state='Refusé — nouvel essai temporisé';this.log('Écran','Maintien refusé');this.next=this.clock()+30000;}}finally{this.pending=false;}}
 stop(){this.active=false;this.generation++;const l=this.lock;this.lock=null;this.state=this.request?'Inactif':'Non pris en charge';if(l){this.log('Écran','Libération demandée');Promise.resolve().then(()=>l.release()).then(()=>this.log('Écran',l.released?'Libération confirmée':'Libération non confirmée')).catch(()=>this.log('Écran','Libération non confirmée'));}}
}
export class Stability {
 constructor(){this.reset();}
 reset(){this.last=null;this.previous=null;this.totals={observedMs:0,unknownMs:0,screenHeldMs:0,heartLinkedMs:0,cadenceLinkedMs:0,bothLinkedMs:0,heartValidMs:0,cadenceValidMs:0,bothValidMs:0};}
 sample(now,state){if(this.last!==null){const dt=now-this.last;if(dt>0&&Number.isFinite(dt)){if(dt>2000||!this.previous.active||!state.active)this.totals.unknownMs+=dt;else{this.totals.observedMs+=dt;for(const k of ['screenHeld','heartLinked','cadenceLinked','bothLinked','heartValid','cadenceValid','bothValid'])if(this.previous[k]&&state[k])this.totals[k+'Ms']+=dt;}}}this.last=now;this.previous={...state};}
 end(){this.last=null;this.previous=null;}
 snapshot(){return Object.fromEntries(Object.entries(this.totals).map(([k,v])=>[k,Math.round(v)]));}
}
