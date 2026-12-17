export function synthetic(from,to,speed=5,duration=300){
 const rows=[];
 for(let i=-Math.ceil(300/speed);i<=Math.ceil(350/speed);i++){
  const x=i*speed,t=(i+Math.ceil(300/speed))*1000;
  const z=100+(Math.min(x,0)*from+Math.min(Math.max(0,x),duration)*to+Math.max(0,x-duration)*from)/100;
  rows.push({t,now:t,d:x+400,z,x,eligible:true,verticalAccuracy:null});
 }
 return rows;
}
export function simulation(){
 let z=100;
 return Array.from({length:190},(_,i)=>{
  const truth=i<50?0:i<102?5:i<151?-4:0;
  z+=truth*5/100;
  return {d:5*i,z,t:1000*i,eligible:i<150||i>=154,verticalAccuracy:null,truth};
 });
}
