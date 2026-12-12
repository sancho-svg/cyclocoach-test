// Isolated simulation contract. No Web Bluetooth, storage, network, audio or real data.
// Time is monotonic local notification receipt time, not absolute sensor time.
export function createBleProvenance({mode, CadenceReader, HeartReader, decodeCSC}={}){
 if(mode!=='simulation'||![CadenceReader,HeartReader,decodeCSC].every(x=>typeof x==='function'))throw Error('Simulation et décodeurs requis');
 const ages=Object.freeze({cadence:3000,heart:5000}); // stricter of existing core / reader limits
 const slots={cadence:null,heart:null};let now=-1,epoch=0,serial=0,active=false;
 const clock=t=>{if(typeof t!=='number'||!Number.isFinite(t)||t<0||t<now)throw Error('Horloge monotone invalide');now=t;};
 const kind=k=>{if(!Object.hasOwn(slots,k))throw Error('Source inconnue');return k;};
 const current=token=>token&&Object.hasOwn(slots,token.kind)&&slots[token.kind]?.token===token?slots[token.kind]:null;
 const clear=(s,status)=>{s.value=null;s.count=0;s.at=null;s.eventId=null;s.status=status;};
 function expire(s,t){if(s.at!==null&&t-s.at>ages[s.token.kind]){clear(s,'expired');s.reader.reset();s.crank=null;}}
 function reset(t,on){clock(t);slots.cadence=slots.heart=null;active=on;if(on)epoch++;}
 function connect(k,t){kind(k);clock(t);if(!active)throw Error('Session suspendue');const token=Object.freeze({kind:k,epoch,generation:++serial});const reader=k==='cadence'?new CadenceReader():new HeartReader();slots[k]={token,reader,connectedAt:t,lastId:0,lastReceipt:null,crank:null};clear(slots[k],'waiting');return token;}
 function disconnect(token,t){const s=current(token);if(!s)return false;clock(t);slots[token.kind]=null;return true;}
 // Notification IDs are assigned once at the future callback boundary, not on polling.
 // Reject replay and out of order IDs without changing state; no cryptographic attestation.
 function receive(token,p,t){const s=current(token);if(!active||!s)return 'old-link';
  if(!p||p.mode!=='simulation'||!Number.isSafeInteger(p.id)||p.id<1||typeof p.receivedAt!=='number'||!Number.isFinite(p.receivedAt)||p.receivedAt<s.connectedAt||typeof t!=='number'||!Number.isFinite(t)||p.receivedAt>t)return 'rejected';
  if(p.id<=s.lastId||s.lastReceipt!==null&&p.receivedAt<s.lastReceipt)return 'replay';
  clock(t);expire(s,t);s.lastId=p.id;s.lastReceipt=p.receivedAt;
  if(t-p.receivedAt>ages[token.kind]){clear(s,'stale-on-arrival');s.reader.reset();s.crank=null;return s.status;}
  // Distinct cadence events require changed crank counters AND a valid decoded interval.
  // Same crank tuple must not refresh source time or increment confirmation.
  if(token.kind==='cadence'){
   let x;try{x=decodeCSC(p.frame);}catch{x=null;}
   if(!x){s.reader.reset();s.crank=null;clear(s,'invalid');return s.status;}
   if(s.crank&&s.crank.rev===x.rev&&s.crank.ticks===x.ticks)return 'same-crank';
   // Reader resets on a gap >5 s or equal timestamps. A fresh baseline is required.
   const m=s.reader.feed(p.frame,p.receivedAt);s.crank=x;
   if(!m.valid){clear(s,m.status==='invalide'?'invalid':'waiting');return s.status;}
   s.value=m.rpm;
  }else{
   const m=s.reader.feed(p.frame,p.receivedAt);
   if(!m.valid){clear(s,'invalid');return s.status;}s.value=m.bpm;
  }
  s.at=p.receivedAt;s.eventId=p.id;s.count=Math.min(2,s.count+1);s.status=s.count===2?'confirmed':'confirmation';return s.status;
 }
 function sample(t){clock(t);return Object.freeze({mode:'simulation',origin:'injected-ble',active,epoch,at:t,activated:false,sources:Object.freeze(Object.fromEntries(Object.keys(ages).map(k=>{const s=slots[k];if(s)expire(s,t);return [k,Object.freeze({generation:s?.token.generation??null,status:!active?'suspended':s?.status??'unlinked',value:s?.status==='confirmed'?s.value:null,sourceAt:s?.at??null,eventId:s?.eventId??null,confirmations:s?.count??0})];})))});}
 return Object.freeze({start:t=>reset(t,true),suspend:t=>reset(t,false),connect,disconnect,receive,sample});
}
