import {decodeCSC,CadenceReader,AdviceGate,BluetoothCadence} from './h6g3g6c51-cadence.mjs';
const cases=[];const test=(name,fn)=>cases.push([name,fn]);
const assert={ok(v,msg){if(!v)throw Error(msg||'assertion fausse');},equal(a,b){if(!Object.is(a,b))throw Error(`${a} != ${b}`);},deepEqual(a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw Error('objets différents');},throws(fn){let failed=false;try{fn();}catch{failed=true;}if(!failed)throw Error('exception attendue');},async rejects(p,re){let failed=false;try{await p;}catch(e){if(re&&!re.test(e.message))throw e;failed=true;}if(!failed)throw Error('rejet attendu');}};
function packet(r,t,f=2){const v=new DataView(new ArrayBuffer(1+(f&1?6:0)+(f&2?4:0)));v.setUint8(0,f);if(f&2){const o=1+(f&1?6:0);v.setUint16(o,r,true);v.setUint16(o+2,t,true);}return v;}
const close=(a,b)=>assert.ok(Math.abs(a-b)<0.2,`${a} != ${b}`);
const feed=(r)=>{r.feed(packet(10,1000),0);return r.feed(packet(11,1683),670);};
test('crank only',()=>assert.deepEqual(decodeCSC(packet(123,456)),{rev:123,ticks:456}));
test('wheel and crank',()=>assert.deepEqual(decodeCSC(packet(123,456,3)),{rev:123,ticks:456}));
test('wheel only not cadence',()=>assert.equal(decodeCSC(packet(0,0,1)),null));
test('reserved flags',()=>assert.throws(()=>decodeCSC(packet(0,0,6))));
test('truncated',()=>assert.throws(()=>decodeCSC(new DataView(Uint8Array.of(2,0).buffer))));
test('empty flags',()=>assert.throws(()=>decodeCSC(packet(0,0,0))));
test('first packet unavailable',()=>assert.equal(new CadenceReader().feed(packet(10,100),0).rpm,null));
test('90 rpm',()=>close(feed(new CadenceReader()).rpm,90));
test('60 rpm',()=>{let r=new CadenceReader();r.feed(packet(10,0),0);close(r.feed(packet(11,1024),1000).rpm,60);});
test('both counters wrap',()=>{let r=new CadenceReader();r.feed(packet(65535,65000),0);close(r.feed(packet(0,147),670).rpm,90);});
test('multiple rotations',()=>{let r=new CadenceReader();r.feed(packet(10,0),0);close(r.feed(packet(13,2048),2000).rpm,90);});
test('counter reset rejected',()=>{let r=new CadenceReader();feed(r);assert.equal(r.feed(packet(0,2000),1200).valid,false);});
test('zero event delta rejected',()=>{let r=new CadenceReader();feed(r);assert.equal(r.feed(packet(12,1683),1200).valid,false);});
test('implausible rpm rejected',()=>{let r=new CadenceReader();feed(r);assert.equal(r.feed(packet(12,1690),1200).valid,false);});
test('no signal timeout',()=>{let r=new CadenceReader();feed(r);assert.equal(r.read(4200).status,'signal perdu');});
test('no turns despite packets',()=>{let r=new CadenceReader();feed(r);for(let t=1000;t<=5000;t+=1000)r.feed(packet(11,1683),t);assert.equal(r.read(5000).status,'aucun tour récent');});
test('after long silence new baseline',()=>{let r=new CadenceReader();feed(r);assert.equal(r.feed(packet(20,8000),7000).valid,false);});
test('after long stop no wrap inferred',()=>{let r=new CadenceReader();feed(r);for(let t=1000;t<=70000;t+=1000)r.feed(packet(11,1683),t);assert.equal(r.feed(packet(12,2366),71000).valid,false);});
test('malformed packet clears measurement',()=>{let r=new CadenceReader();feed(r);assert.equal(r.feed(packet(0,0,0),900).valid,false);});
test('reset clears measurement',()=>{let r=new CadenceReader();feed(r);r.reset();assert.equal(r.read(1000).rpm,null);});
const opts={measurement:{rpm:83,valid:true},low:89,high:91,moving:true,slope:5,canHarder:true,priorityBusy:false,source:'ble'};
function steps(g,from,to,o={}){const a=[];for(let now=from;now<=to;now+=1000){const v=g.step({...opts,...o,now});if(v)a.push(v);}return a;}
test('30 seconds minimum',()=>{let g=new AdviceGate();assert.equal(steps(g,0,29000).length,0);assert.equal(steps(g,30000,30000)[0].direction,'easier');});
test('no persistent repeat',()=>{let g=new AdviceGate();assert.equal(steps(g,0,300000).length,1);});
test('2 min between episodes',()=>{let g=new AdviceGate();steps(g,0,30000);steps(g,31000,31000,{measurement:{rpm:90,valid:true}});assert.equal(steps(g,32000,149000).length,0);assert.equal(steps(g,150000,150000).length,1);});
test('harder only if permitted',()=>{let g=new AdviceGate();assert.equal(steps(g,0,35000,{measurement:{rpm:96,valid:true},canHarder:false}).length,0);assert.equal(steps(g,36000,66000,{measurement:{rpm:96,valid:true}})[0].direction,'harder');});
for(const [name,o] of Object.entries({'unknown slope':{slope:null},'descent':{slope:-2},'stationary':{moving:false},'invalid sensor':{measurement:{rpm:83,valid:false}},'unidentified source':{source:'gps'},'within tolerance':{measurement:{rpm:87,valid:true}},'unknown target':{low:null},'zero':{measurement:{rpm:0,valid:true}}}))test(name+' blocks advice',()=>assert.equal(steps(new AdviceGate(),0,60000,o).length,0));
test('priority blocks advice and releases',()=>{let g=new AdviceGate();assert.equal(steps(g,0,35000,{priorityBusy:true}).length,0);assert.equal(steps(g,36000,36000).length,1);});
test('sample gap resets duration',()=>{let g=new AdviceGate();steps(g,0,29000);assert.equal(steps(g,34000,63000).length,0);assert.equal(steps(g,64000,64000).length,1);});
test('target change resets duration',()=>{let g=new AdviceGate();steps(g,0,29000);assert.equal(steps(g,30000,59000,{low:90,high:92}).length,0);assert.equal(steps(g,60000,60000,{low:90,high:92}).length,1);});
test('simulation cannot carry elapsed to real',()=>{let g=new AdviceGate();steps(g,0,29000,{source:'simulation'});assert.equal(steps(g,30000,59000).length,0);});
function fake(){const c=new EventTarget();c.startNotifications=async()=>c;const d=new EventTarget();d.name='Fictif';d.gatt={connected:false,connect:async()=>{d.gatt.connected=true;return d.gatt;},disconnect:()=>{d.gatt.connected=false;},getPrimaryService:async id=>{assert.equal(id,0x1816);return {getCharacteristic:async id=>{assert.equal(id,0x2a5b);return c;}};}};const bluetooth={requestDevice:async o=>{assert.deepEqual(o.filters,[{services:[0x1816]}]);return d;}};return {c,d,bluetooth};}
test('mock GATT real packet path and disconnection',async()=>{let {c,d,bluetooth}=fake(),now=0,s;const b=new BluetoothCadence({bluetooth,clock:()=>now,onState:x=>s=x});assert.equal(await b.connect(),'Fictif');c.value=packet(10,1000);c.dispatchEvent(new Event('characteristicvaluechanged'));now=670;c.value=packet(11,1683);c.dispatchEvent(new Event('characteristicvaluechanged'));close(s.rpm,90);d.gatt.connected=false;d.dispatchEvent(new Event('gattserverdisconnected'));assert.equal(s.rpm,null);assert.equal(b.device,null);c.dispatchEvent(new Event('characteristicvaluechanged'));assert.equal(s.rpm,null);});
test('mock permission cancellation',async()=>{let b=new BluetoothCadence({bluetooth:{requestDevice:async()=>{throw Error('refus');}}});await assert.rejects(b.connect(),/refus/);assert.equal(b.busy,false);assert.equal(b.device,null);});
test('mock notification failure cleans up',async()=>{let {c,d,bluetooth}=fake();c.startNotifications=async()=>{throw Error('échec');};let b=new BluetoothCadence({bluetooth});await assert.rejects(b.connect(),/échec/);assert.equal(d.gatt.connected,false);assert.equal(b.device,null);});
test('mock manual disconnect',async()=>{let {d,bluetooth}=fake();let b=new BluetoothCadence({bluetooth});await b.connect();b.disconnect();assert.equal(d.gatt.connected,false);assert.equal(b.read().valid,false);});

test('Horloge non valide : mesure masquée',()=>{let r=new CadenceReader();feed(r);assert.equal(r.read(NaN).valid,false);assert.equal(r.read(600).valid,false);});
test('Annulation pendant le sélecteur : aucune connexion',async()=>{let {d}=fake(),resolve;let b=new BluetoothCadence({bluetooth:{requestDevice:()=>new Promise(r=>resolve=r)}});let p=b.connect();b.disconnect();resolve(d);await assert.rejects(p,/annulée/);assert.equal(d.gatt.connected,false);assert.equal(b.device,null);});
test('Annulation pendant la connexion GATT',async()=>{let {d,bluetooth}=fake(),resolve;d.gatt.connect=()=>new Promise(r=>resolve=()=>{d.gatt.connected=true;r(d.gatt);});let b=new BluetoothCadence({bluetooth});let p=b.connect();await Promise.resolve();b.disconnect();resolve();await assert.rejects(p,/annulée/);assert.equal(d.gatt.connected,false);});
test('Pas de reconnexion après déconnexion',async()=>{let {d,bluetooth}=fake(),n=0;let request=bluetooth.requestDevice;bluetooth.requestDevice=async o=>{n++;return request(o);};let b=new BluetoothCadence({bluetooth});await b.connect();d.gatt.connected=false;d.dispatchEvent(new Event('gattserverdisconnected'));assert.equal(n,1);assert.equal(b.device,null);});
export async function runCadenceTests(){const results=[];for(const [name,fn] of cases){try{await fn();results.push(['C51 · '+name,true]);}catch(e){results.push(['C51 · '+name,false,e.message]);}}return results;}
