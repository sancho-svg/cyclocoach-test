// Descriptive indicators, not physiological measurements or detected gear shifts.
export function diagnostics(samples,targets){
 const episodes=targets.map(()=>({seconds:0,count:0,recovered:0,recoverySeconds:0}));let active=null;const blocks=[];let block=null;
 function close(){if(block&&block.seconds>=300)blocks.push(block);block=null;}
 for(const s of samples){const {dt,grade,hr,cadence,speed,band}=s;const valid=dt>0&&dt<=5&&Number.isFinite(cadence)&&cadence>0&&cadence<=200;
 if(!valid||band<0||!targets[band])active=null;else {const [low,min]=targets[band],e=episodes[band];if(active?.band!==band)active=null;if(cadence<low){e.seconds+=dt;if(!active){active={band,time:0,below:0};}active.below+=dt;if(active.below>=5&&!active.counted){e.count++;active.counted=true;}}if(active){active.time+=dt;if(cadence>=min){if(active.counted){e.recovered++;e.recoverySeconds+=active.time;}active=null;}}}
 if(!valid||!Number.isFinite(hr)||hr<35||hr>220||!Number.isFinite(grade)||Math.abs(grade)>.5||speed<10){close();continue;}
 if(!block)block={seconds:0,hr:0,speed:0,cadence:0};block.seconds+=dt;block.hr+=hr*dt;block.speed+=speed*dt;block.cadence+=cadence*dt;if(block.seconds>=300)close();
 }close();let drift=null;for(let i=0;i<blocks.length;i++)for(let j=i+1;j<blocks.length;j++){const a=blocks[i],b=blocks[j],v=x=>x.speed/x.seconds,c=x=>x.cadence/x.seconds;if(Math.abs(v(a)/v(b)-1)<=.05&&Math.abs(c(a)-c(b))<=5){drift={percent:100*((b.hr/b.seconds)/(a.hr/a.seconds)-1),firstHr:a.hr/a.seconds,lastHr:b.hr/b.seconds};break;}if(drift)break;}
 return {episodes,drift,flatBlocks:blocks.length};
}
