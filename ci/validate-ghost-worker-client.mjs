import assert from 'node:assert/strict';
import {createReader} from '../banc-r18n-fantome-lecture-worker/client.mjs';
let workers=[];
class FakeWorker {
 constructor(url,{type}){assert.equal(type,'module');assert.match(url.pathname,/worker\.mjs$/);workers.push(this)}
 postMessage(msg){this.job=msg.job;this.kind=msg.kind}
 terminate(){this.terminated=true}
 emit(type,params={}){this.onmessage({data:{job:this.job,type,...params}})}
}
Object.defineProperty(globalThis,'navigator',{value:{onLine:false},configurable:true});
globalThis.document={hidden:false};globalThis.Worker=FakeWorker;
let phases=[];const reader=createReader({onPhase:(...a)=>phases.push(a)});
const first=reader.run();assert.equal(workers.length,1);assert.equal(workers[0].kind,'run');
await assert.rejects(reader.run(),/busy/);
workers[0].emit('phase',{stage:'catalogue',i:1,n:2});assert.deepEqual(phases.at(-1),['catalogue',1,2]);
reader.clear();await assert.rejects(first,/interrupted/);assert.equal(workers[0].terminated,true);
const next=reader.run();workers[0].emit('result',{value:'stale'});assert.equal(workers.length,2);
workers[1].emit('result',{value:{summary:42}});assert.deepEqual(await next,{summary:42});
const review=reader.prepare('fake');assert.equal(workers.length,2);assert.equal(workers[1].kind,'prepare');
workers[1].onerror();await assert.rejects(review,/worker-error/);assert.equal(workers[1].terminated,true);
navigator.onLine=true;await assert.rejects(reader.run(),/offline-required/);assert.equal(workers.length,2);
navigator.onLine=false;document.hidden=true;await assert.rejects(reader.run(),/offline-required/);
document.hidden=false;const end=reader.run();workers[2].emit('error');await assert.rejects(end,/read-refused/);
assert.equal(workers[2].terminated,true);reader.clear();console.log('R18N : worker-client cancellation, stale result, retry, offline/hidden guards and error checks passed.');
