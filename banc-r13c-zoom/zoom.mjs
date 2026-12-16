// Scale only. Neither screen anchor nor actual course can be changed by this controller.
export const MIN=.175,MAX=2.8,DEFAULT=.7,STEP=Math.SQRT2;
export function createZoom(){
 let scale=DEFAULT,pinch=null,changes=0;
 const set=n=>{if(Number.isFinite(n)&&n>0){const next=Math.max(MIN,Math.min(MAX,n));if(next!==scale){scale=next;changes++}}return scale};
 return {get scale(){return scale},get changes(){return changes},increase:()=>{pinch=null;return set(scale*STEP)},decrease:()=>{pinch=null;return set(scale/STEP)},begin:d=>{pinch=Number.isFinite(d)&&d>=8?{distance:d,scale}:null},move:d=>pinch&&Number.isFinite(d)&&d>=8?set(pinch.scale*d/pinch.distance):scale,end:()=>{pinch=null},reset:()=>{pinch=null;return set(DEFAULT)}};
}
export function attachPinch(element,zoom,draw){
 const pointers=new Map();
 const distance=()=>{const [a,b]=[...pointers.values()];return Math.hypot(a.x-b.x,a.y-b.y)};
 element.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});try{element.setPointerCapture(e.pointerId)}catch{}if(pointers.size===2)zoom.begin(distance());else zoom.end()});
 element.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){zoom.move(distance());draw()}});
 const finish=e=>{if(!pointers.delete(e.pointerId))return;zoom.end();if(pointers.size===2)zoom.begin(distance())};
 for(const name of ['pointerup','pointercancel','lostpointercapture'])element.addEventListener(name,finish);
 return ()=>{pointers.clear();zoom.end()};
}
