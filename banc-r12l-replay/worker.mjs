import {inspectCoverage} from './coverage.mjs';
import {replayDirections} from '../banc-r12j-replay-direction/replay.mjs';
self.onmessage=e=>{
 let coverage;
 try{coverage=inspectCoverage(e.data?.item)}catch{self.postMessage({ok:false,code:'coverage-error'});return}
 if(!coverage.eligible){self.postMessage({ok:true,coverage,result:null});return}
 try{self.postMessage({ok:true,coverage,result:replayDirections(e.data.item)})}catch{self.postMessage({ok:false,code:'engine-error',coverage})}
};
