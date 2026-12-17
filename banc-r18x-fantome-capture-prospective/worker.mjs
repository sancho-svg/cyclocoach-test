import {corroborate} from './corroborate.mjs';
self.onmessage=async e=>{try{self.postMessage(await corroborate(e.data.trace,e.data.raw,{sameRideConfirmed:true}))}catch{self.postMessage(null)}};
