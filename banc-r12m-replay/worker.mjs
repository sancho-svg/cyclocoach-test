import {inspectCoverage} from '../banc-r12l-replay/coverage.mjs';
import {replayDirections} from '../banc-r12j-replay-direction/replay.mjs';
import {partialReplay} from './partial.mjs';
self.onmessage=e=>{
 let coverage;
 try{coverage=inspectCoverage(e.data?.item)}catch{self.postMessage({ok:false,code:'coverage-error'});return}
 try{
  if(!coverage.eligible){self.postMessage({ok:true,coverage,result:null,partial:coverage.status==='sparse-edges'?partialReplay(e.data.item):null});return}
  self.postMessage({ok:true,coverage,result:replayDirections(e.data.item),partial:null})
 }catch{self.postMessage({ok:false,code:'engine-error'})}
};
