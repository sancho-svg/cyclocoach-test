import {read} from './catalogue-local.mjs';
import {select} from './manquante.mjs';
self.onmessage=async({data})=>{
 try{self.postMessage(select(data,await read(true),Date.now()))}
 catch{self.postMessage({status:'INDEX'})}
};
