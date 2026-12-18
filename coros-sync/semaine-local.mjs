import {read} from './catalogue-local.mjs';
import {preview} from './semaine.mjs';
self.onmessage=async({data})=>{
 try{
  const catalog=await read();
  self.postMessage({code:catalog?'INDEX-OK':'INDEX-ABSENT',summary:preview(data,catalog)});
 }catch{self.postMessage({code:'INDEX-A-VERIFIER',summary:preview(data,null)})}
};
