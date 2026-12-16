 const now=Date.parse('2026-12-16T12:00:00Z'),DAY=86400000;
 const trace={length:4000,coverage:1,samples:Array.from({length:201},(_,i)=>({lat:49+i*20/111195,lon:.2}))};
 const indoor={kind:'indoor-power',protocol:'steady-20min',setup:'bike-A',durationS:1200,cadence:90,temperature:19,workload:150,powerDevice:'meter-A'};
 const road={...indoor,kind:'road-speed',workload:20,trace,headwind:0,crosswind:1,surface:'dry'};
 const record=(age,heart,ref=indoor,extra={})=>({...ref,activityId:'r'+age,at:now-age*DAY,heart,primary:true,quality:'strict',continuous:true,steady:true,coverage:1,heartSensorVerified:true,conditionsVerified:true,powerMeasured:true,calibrationVerified:true,noDraftingConfirmed:true,...extra});
 export const series=(ref=indoor,a=130,b=138)=>[1,5,9,13,22,26,30,34].map((x,i)=>record(x,i<4?a:b,ref));

export {indoor,road};
