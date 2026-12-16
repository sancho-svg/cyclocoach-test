// R13J — fixed screen controls, no GPS or map mutation.
import {openAuthorizedOwner} from '../banc-r13h-reconnexion/owner.mjs';
import {createSensorControls} from '../banc-r13f-ble-owner/indicators.mjs';
export const glyphs={stopped:'—',connecting:'…',disconnected:'×',measured:'✓',simulated:'≈',waiting:'!'};
const roles=['cadence','heart'],names={cadence:'Cadence',heart:'Fréquence cardiaque'};
export function mountSensors({document,allowed,open=()=>openAuthorizedOwner({bluetooth:navigator.bluetooth,storage:localStorage,locks:navigator.locks}),confirmStop=()=>window.confirm('Confirme que tu es arrêté dans un lieu sûr.'),notify=()=>{}}){
 const $=id=>document.getElementById(id);let owner=null,controls=null,opening=false,closing=false,revision=0,safe=false,message='Capteurs non activés.',last=null,autoAttempted=false;
 function render(){
  const s=controls?.snapshot();
  for(const k of roles){
   const b=$('sensor-'+k),v=s?.[k],state=v?.status??'stopped';
   b.dataset.state=state;b.querySelector('.sensor-mark').textContent=glyphs[state]??'—';
   b.setAttribute('aria-label',names[k]+' : '+(v?.label??'Non activé'));
   b.title=names[k]+' : '+(v?.label??'Non activé');
   const pending=owner?.ports[k].view();const cancel=$('cancel-'+k);cancel.hidden=!pending?.connecting||closing;cancel.disabled=cancel.hidden||!allowed();
   if(pending?.suspended&&!pending.connecting){b.title+=' — recherche suspendue, appui pour réessayer';b.setAttribute('aria-label',b.title)}b.disabled=!controls||closing||!allowed()||state==='connecting'||state==='stopped';
  }
  $('sensor-enable').disabled=!allowed()||!!owner||opening||closing;
  $('sensor-end').disabled=(!owner&&!opening)||closing;
  $('sensorStatus').textContent=message;
  notify();
 }
 async function start(automatic=false){
  if(!allowed()||owner||opening||closing||(!automatic&&!confirmStop()))return;
  if(automatic&&autoAttempted)return;autoAttempted=true;
  const token=++revision;opening=true;message='Recherche des autorisations existantes…';render();
  try{
   const next=await open();
   if(token!==revision||!allowed()){await next.stop();message='Activation annulée — capteurs arrêtés.';return}
   owner=next;controls=createSensorControls({ports:owner.ports,live:true,isSafeStop:()=>safe,onChange:render});
   message='Capteurs autorisés : recherche automatique. Aucun sélecteur ouvert.';owner.tick();
  }catch{message='Bluetooth ou autorisations indisponibles. Le GPS reste utilisable.'}
  finally{opening=false;render()}
 }
 async function press(k){
  if(!controls||closing||!allowed()||!confirmStop())return;
  const old=controls;
  safe=true;let p;
  try{p=old.press(k)}finally{safe=false}
  const result=await p;if(old!==controls||closing)return;
  message=names[k]+' : '+(result==='detail'?old.snapshot()[k].label:({measured:'mesure valide',waiting:'lié, en attente de mesure',busy:'tentative en cours','permission-required':'autorisation à rétablir à l’arrêt dans le banc BLE',timeout:'délai dépassé',failed:'reconnexion non confirmée',cancelled:'tentative annulée'})[result]??result);render();
 }
 async function stop(){
  revision++;autoAttempted=true;
  if(!owner){if(opening){message='Activation annulée — attente de la réponse native.';render()}return}
  if(closing)return;
  closing=true;last=owner.summary();controls.stop();message='Arrêt BLE — attente du règlement des opérations.';render();
  try{await owner.stop();message='Capteurs arrêtés.'}catch{message='Libération BLE non confirmée.'}
  finally{owner=null;controls=null;closing=false;render()}
 }
 $('sensor-enable').onclick=()=>void start();$('sensor-end').onclick=()=>{if(confirmStop())void stop()};
 for(const k of roles){$('sensor-'+k).onclick=()=>void press(k);$('cancel-'+k).onclick=()=>{if(!owner||closing||!allowed()||!confirmStop())return;if(owner.cancel(k)){message=names[k]+' : annulation demandée, reprise manuelle après règlement natif.';render()}}}
 function tick(){if(!allowed()){if(owner||opening)void stop();render();return}if(!owner&&!opening&&!closing&&!autoAttempted){void start(true);return}if(owner&&!closing)owner.tick();render()}
 return {render,tick,stop,summary:()=>({active:!!owner&&!closing,opening,closing,autoAttempted,last:owner?.summary()??last,coordinatesExported:false})};
}
