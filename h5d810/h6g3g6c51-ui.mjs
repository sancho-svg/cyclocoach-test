import {BluetoothCadence} from './h6g3g6c51-cadence.mjs';
export function renderCadencePilot(root){
 const $=id=>root.querySelector('[data-c51="'+id+'"]');
 const supported=Boolean(globalThis.isSecureContext&&navigator.bluetooth);let name='',message='Déconnecté',active=false;
 const render=s=>{$('rpm').textContent=s.valid?String(Math.round(s.rpm)):'—';$('status').textContent=(name?name+' · ':'')+s.status;};
 const ble=new BluetoothCadence({onState:s=>{if(s.status==='déconnecté'){name='';active=false;}render(s);buttons();}});
 function buttons(){$('connect').disabled=!supported||!$('consent').checked||ble.busy||Boolean(ble.device)||document.hidden;$('stop').disabled=!ble.busy&&!ble.device;}
 $('support').textContent=supported?'Web Bluetooth détecté (compatibilité du capteur non vérifiée).':'Web Bluetooth indisponible sur ce navigateur.';
 $('consent').onchange=()=>{if(!$('consent').checked)stop();buttons();};
 function stop(){active=false;name='';ble.disconnect();$('consent').checked=false;buttons();}
 $('stop').onclick=stop;
 $('connect').onclick=async()=>{if($('connect').disabled)return;active=true;try{const p=ble.connect();buttons();const selected=await p;if(!active||document.hidden){stop();return;}name=selected;render(ble.read());}catch(e){active=false;name='';$('status').textContent='Connexion non établie : '+e.message;$('rpm').textContent='—';}finally{if(!ble.device)$('consent').checked=false;buttons();}};
 // A hidden page stops the pilot. No automatic re-pairing, no writes to the sensor.
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else buttons();});
 addEventListener('pagehide',stop);
 setInterval(()=>{if(active&&ble.device&&!ble.busy)render(ble.read());buttons();},500);
 buttons();
}
