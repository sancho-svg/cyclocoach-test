import {acquire} from './owner.mjs';
let lease=null;
self.onmessage=async e=>{try{if(e.data==='acquire'){if(lease)throw Error('Déjà détenu');lease=await acquire(navigator.locks);self.postMessage('acquired');}else if(e.data==='release'){if(!lease)throw Error('Non détenu');await lease.release();lease=null;self.postMessage('released');}}catch{self.postMessage('refused');}};
