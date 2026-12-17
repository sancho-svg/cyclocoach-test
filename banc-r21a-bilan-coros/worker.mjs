import {inspectFit} from './fit-energy.mjs';
import {inventory,totals} from './bilan.mjs';
self.onmessage=async({data:files})=>{
 const accepted=[];let rejected=0;
 for(const f of files){
  try{accepted.push(await inspectFit(await f.arrayBuffer()))}catch{rejected++}
  self.postMessage({done:accepted.length+rejected});
 }
 const list=inventory(accepted);
 self.postMessage({rejected,grouped:accepted.length-list.length,totals:totals(list)});
};
self.postMessage({ready:true});
