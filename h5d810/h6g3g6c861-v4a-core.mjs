export function readRoles(storage){const raw=storage.getItem('cyclocoach-known-ble-v1');if(!raw)return {heart:null,cadence:null};const v=JSON.parse(raw);if(!v||Object.keys(v).sort().join(',')!=='cadence,heart'||['heart','cadence'].some(k=>v[k]!==null&&(typeof v[k]!=='string'||!v[k]||v[k].length>512))||(v.heart&&v.heart===v.cadence))throw Error('Associations illisibles');return v;}
export function findKnown(devices,id){if(!id)return null;const m=devices.filter(d=>d.id===id&&d.gatt);return m.length===1?m[0]:null;}
const allowedNames=['NetworkError','NotAllowedError','NotFoundError','SecurityError','InvalidStateError','NotSupportedError','AbortError','TypeError','OperationError','Error','UnknownError'];
export const errorType=e=>allowedNames.includes(e?.name)?e.name:'Autre erreur';
// Only a previously authorized object is watched. Never retain radio payload or address.
export async function presence(device,{signal,ms=12000,log=()=>{}}={}){
 if(signal?.aborted)return 'cancelled';
 if(typeof device.watchAdvertisements!=='function')return 'unsupported';
 const controller=new AbortController();let timer,done=false,finish,abort=()=>finish('cancelled');
 const result=new Promise(resolve=>{finish=s=>{if(done)return;done=true;resolve(s);};});
 const onAd=()=>finish('seen');
 device.addEventListener('advertisementreceived',onAd);signal?.addEventListener('abort',abort,{once:true});
 timer=setTimeout(()=>finish('timeout'),ms);
 try{Promise.resolve(device.watchAdvertisements({signal:controller.signal})).catch(e=>{if(!done){log('radio_error',errorType(e));finish('error');}});}catch(e){log('radio_error',errorType(e));finish('error');}
 try{return await result;}finally{clearTimeout(timer);device.removeEventListener('advertisementreceived',onAd);signal?.removeEventListener('abort',abort);controller.abort();}
}
export const mayConnect=(result,signal)=>!signal?.aborted&&['seen','unsupported','error','timeout'].includes(result);
