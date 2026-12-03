import {BluetoothHeart} from './h6g3g6c52-heart.mjs';
export function renderHeartPilot(root,cadenceRoot){
 const $=id=>root.querySelector('[data-c52="'+id+'"]');const supported=Boolean(globalThis.isSecureContext&&navigator.bluetooth);let name='',active=false;
 const render=s=>{$('bpm').textContent=s.valid?String(s.bpm):'—';$('status').textContent=(name?name+' · ':'')+s.status;};
 const ble=new BluetoothHeart({onState:s=>{if(s.status==='déconnecté'){name='';active=false;}render(s);buttons();}});
 function buttons(){$('connect').disabled=!supported||!$('consent').checked||ble.busy||Boolean(ble.device)||document.hidden;$('stop').disabled=!ble.busy&&!ble.device;}
 function stop(){active=false;name='';ble.disconnect();$('consent').checked=false;buttons();}
 function stopAll(){stop();const c=cadenceRoot.querySelector('[data-c51="consent"]');c.checked=false;c.dispatchEvent(new Event('change'));}
 $('support').textContent=supported?'Web Bluetooth détecté (ceinture non vérifiée).':'Web Bluetooth indisponible.';
 $('consent').onchange=()=>{if(!$('consent').checked)stop();buttons();};$('stop').onclick=stop;$('allstop').onclick=stopAll;
 $('connect').onclick=async()=>{if($('connect').disabled)return;active=true;try{const p=ble.connect();buttons();const selected=await p;if(!active||document.hidden){stop();return;}name=selected;render(ble.read());}catch(e){active=false;name='';$('status').textContent='Connexion non établie : '+e.message;$('bpm').textContent='—';}finally{if(!ble.device)$('consent').checked=false;buttons();}};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else buttons();});addEventListener('pagehide',stop);
 setInterval(()=>{if(active&&ble.device&&!ble.busy)render(ble.read());buttons();},500);buttons();return {stopAll};
}
