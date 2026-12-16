import {createOwner} from './owner.mjs';
import {createSensorControls} from './indicators.mjs';
export async function runTests(){
 const checks=[],test=async(name,fn)=>{let ok=false;try{ok=(await fn())===true}catch{}checks.push({name,ok})};
 function fixture({external=false,missing=false}={}){
  let now=0,released=0,tail=Promise.resolve(),inFlight=0,maximum=0;
  const channels={},calls={cadence:0,heart:0},devices={cadence:missing?null:{gatt:{connected:external}},heart:{gatt:{connected:false}}};
  const gate={run(fn,s){const p=tail.then(()=>s.aborted?false:fn());tail=p.catch(()=>{});return p}};
  const makeChannel=k=>{let linked=false,valid=false,finish=null;const c={device:null,clean(){linked=false;valid=false;if(c.device)c.device.gatt.connected=false},view:()=>({linked,valid,value:valid?90:null}),handshake(d,s){calls[k]++;inFlight++;maximum=Math.max(maximum,inFlight);return new Promise(ok=>finish=good=>{inFlight--;linked=good&&!s.aborted;d.gatt.connected=linked;ok(linked)})},finish:good=>finish(good),valid:()=>{valid=true},lose:()=>{linked=false;valid=false;c.device.gatt.connected=false}};channels[k]=c;return c};
  const m=createOwner({devices,lease:{release(){released++}},clock:()=>now,makeChannel,makeGate:()=>gate});
  return {m,channels,calls,devices,released:()=>released,maximum:()=>maximum,advance:n=>now+=n};
 }
 const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve()};
 await test('aucun GATT avant activation',()=>{const f=fixture();return f.calls.cadence===0&&f.calls.heart===0});
 await test('autorisation absente sans sélecteur automatique',async()=>{const f=fixture({missing:true});return await f.m.ports.cadence.reconnect()==='permission-required'&&f.calls.cadence===0});
 await test('liaison externe préservée',async()=>{const f=fixture({external:true});return await f.m.ports.cadence.reconnect()==='external-link'&&f.devices.cadence.gatt.connected&&f.calls.cadence===0});
 await test('deux GATT sérialisés',async()=>{const f=fixture(),a=f.m.ports.cadence.reconnect(),b=f.m.ports.heart.reconnect();await flush();if(f.calls.cadence!==1||f.calls.heart!==0)return false;f.channels.cadence.finish(true);await a;await flush();f.channels.heart.finish(true);await b;return f.maximum()===1&&f.m.summary().roles.heart.linked});
 await test('double commande partage une seule tentative',async()=>{const f=fixture(),a=f.m.ports.cadence.reconnect(),b=f.m.ports.cadence.reconnect();await flush();f.channels.cadence.finish(true);await a;return a===b&&f.calls.cadence===1});
 await test('connexion sans mesure puis notification valide',async()=>{const f=fixture(),p=f.m.ports.cadence.reconnect();await flush();f.channels.cadence.finish(true);await p;if(f.m.ports.cadence.view().valid)return false;f.channels.cadence.valid();return f.m.ports.cadence.view().valid});
 await test('reconnexion ciblée conserve autre liaison',async()=>{const f=fixture(),h=f.m.ports.heart.reconnect();await flush();f.channels.heart.finish(true);await h;f.channels.heart.valid();const p=f.m.ports.cadence.reconnect();await flush();f.channels.cadence.finish(true);await p;return f.m.ports.heart.view().valid&&f.calls.heart===1});
 await test('échec temporisé avant nouvelle tentative automatique',async()=>{const f=fixture(),p=f.m.ports.cadence.reconnect();await flush();f.channels.cadence.finish(false);await p;f.m.tick();await flush();if(f.calls.cadence!==1)return false;f.channels.heart.finish(true);await flush();f.advance(3000);f.m.tick();await flush();if(f.calls.cadence!==2)return false;f.channels.cadence.finish(true);await flush();return f.m.ports.cadence.view().linked});
 await test('arrêt conserve verrou jusqu’au retour natif',async()=>{const f=fixture(),p=f.m.ports.cadence.reconnect();await flush();const stop=f.m.stop();await flush();if(f.released()!==0)return false;f.channels.cadence.finish(true);await p;await stop;return f.released()===1&&!f.m.ports.cadence.view().linked&&await f.m.ports.heart.reconnect()==='cancelled'});
 await test('annulation manuelle ne coupe pas autre capteur',async()=>{const f=fixture(),ctl=new AbortController(),p=f.m.ports.cadence.reconnect(ctl.signal);await flush();ctl.abort();f.channels.cadence.finish(true);return await p==='cancelled'&&!f.m.ports.cadence.view().linked&&f.calls.heart===0});
 await test('tentative automatique visible et pas de doublon manuel',async()=>{const f=fixture(),p=f.m.ports.cadence.reconnect();const ui=createSensorControls({ports:f.m.ports,live:true,isSafeStop:()=>true});if(ui.snapshot().cadence.status!=='connecting'||await ui.press('cadence')!=='busy')return false;await flush();f.channels.cadence.finish(true);await p;return ui.snapshot().cadence.status==='waiting'});
 await test('arrêt sans connexion libère une fois',async()=>{const f=fixture();await f.m.stop();await f.m.stop();f.m.tick();return f.released()===1&&f.calls.cadence===0});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
