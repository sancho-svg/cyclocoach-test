// P22/P22.1: presentation and independent reconnect commands. No radio access here.
const kinds=['cadence','heart'],range={cadence:[15,220],heart:[25,250]};
export function sensorIndicator(kind,v,{live=false,pending=false,active=true}={}){
 if(!kinds.includes(kind))throw Error('unknown-role');
 const [lo,hi]=range[kind],linked=v?.linked===true;
 const measured=linked&&v?.valid===true&&Number.isFinite(v.value)&&v.value>=lo&&v.value<=hi;
 const status=!active?'stopped':pending?'connecting':!linked?'disconnected':measured&&live?'measured':measured?'simulated':'waiting';
 const labels={stopped:'Arrêté',connecting:'Reconnexion en cours',disconnected:'Déconnecté',measured:'Connecté — mesure récente valide',simulated:'Simulation — non validée',waiting:'Connecté — mesure absente ou non fiable'};
 return {kind,status,label:labels[status],valid:status==='measured',linked:active&&linked,action:status==='disconnected'?'reconnect':status==='waiting'||status==='measured'||status==='simulated'?'detail':'none'};
}
// A single owner of the actual BLE connections supplies these ports. Never instantiate
// a second BLE owner from the map; the adapter cannot start a ride or touch navigation.
export function createSensorControls({ports,live=false,isSafeStop=()=>false,onChange=()=>{},clock=()=>0}){
 let active=true;const pending={cadence:null,heart:null},last={cadence:null,heart:null};
 function snapshot(){return Object.fromEntries(kinds.map(kind=>{let v=null;try{v=ports[kind]?.view()}catch{}return [kind,{...sensorIndicator(kind,v,{live,pending:!!pending[kind]||v?.connecting===true,active}),lastResult:last[kind]}]}))}
 function emit(){onChange(snapshot())}
 async function press(kind){
  if(!kinds.includes(kind)||!active)return 'inactive';
  if(!isSafeStop())return 'safe-stop-required';
  if(pending[kind]||snapshot()[kind].status==='connecting')return 'busy';
  const state=snapshot()[kind];
  if(state.action==='detail')return 'detail';
  if(state.action!=='reconnect'||typeof ports[kind]?.reconnect!=='function')return 'unavailable';
  const token={ctl:new AbortController(),started:clock()};pending[kind]=token;last[kind]=null;emit();
  try{
   const result=await ports[kind].reconnect(token.ctl.signal);
   if(!active||token.ctl.signal.aborted)return 'cancelled';
   let v=null;try{v=ports[kind].view()}catch{}
   const s=sensorIndicator(kind,v,{live});
   last[kind]=s.status==='measured'?'measured':s.linked?'waiting':result==='permission-required'?'permission-required':result==='timeout'?'timeout':'failed';
   return last[kind];
  }catch{if(!active||token.ctl.signal.aborted)return 'cancelled';last[kind]='failed';return 'failed'}
  finally{if(pending[kind]===token){pending[kind]=null;emit()}}
 }
 function cancel(kind){if(!kinds.includes(kind)||!pending[kind])return false;pending[kind].ctl.abort();last[kind]='cancelled';emit();return true}
 function stop(){active=false;for(const k of kinds)if(pending[k])pending[k].ctl.abort();emit()}
 return {snapshot,press,cancel,stop,tick:emit};
}
