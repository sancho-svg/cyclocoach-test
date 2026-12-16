import {replayDirections} from '../banc-r12j-replay-direction/replay.mjs';
self.onmessage=e=>{try{const result=replayDirections(e.data?.item);self.postMessage({ok:true,result})}catch{self.postMessage({ok:false,code:'trace-refused'})}};
