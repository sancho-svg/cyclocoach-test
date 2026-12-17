import {TransitionMonitor,display} from './transition.mjs';
import {simulation} from './scenarios.mjs';
const $=s=>document.querySelector(s),button=$('button'),canvas=$('canvas'),rows=simulation();
let g,timer=null,i=0,series=[],ended=false;
function plot(){
 const width=canvas.clientWidth,height=canvas.clientHeight,scale=Math.min(devicePixelRatio||1,3);
 canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
 const ctx=canvas.getContext('2d');ctx.scale(scale,scale);
 const x=t=>42+t*(width-55)/(rows.length-1),y=z=>10+(6-z)*(height-20)/12;
 ctx.font='12px system-ui';ctx.textBaseline='middle';
 for(const z of [-5,0,5]){
  ctx.beginPath();ctx.moveTo(x(0),y(z));ctx.lineTo(width-12,y(z));ctx.strokeStyle=z===0?'#acbfb6':'#dde6df';ctx.lineWidth=1;ctx.stroke();
  ctx.fillStyle='#566861';ctx.fillText((z>0?'+':'')+z+' %',5,y(z));
 }
 function line(field,color,dash,w){
  ctx.strokeStyle=color;ctx.lineWidth=w;ctx.setLineDash(dash);ctx.lineJoin='round';ctx.beginPath();let live=false;
  series.forEach((v,t)=>{const a=v[field];if(a===null){live=false;return;}
   if(live)ctx.lineTo(x(t),y(a));else ctx.moveTo(x(t),y(a));live=true;});ctx.stroke();
 }
 line('truth','#a36006',[5,4],2);line('value','#007762',[],3);
 if(series.length&&series.at(-1).value!==null){ctx.fillStyle='#007762';ctx.beginPath();ctx.arc(x(series.length-1),y(series.at(-1).value),4,0,2*Math.PI);ctx.fill();}
}
function stop(){clearInterval(timer);timer=null;}
function reset(){
 g=new TransitionMonitor();i=0;series=[];ended=false;
}
function step(){
 const f=rows[i],s=g.observe(f,f.t),view=display(s);
 series.push({truth:f.truth,value:s.value});plot();
 $('#time').textContent=i+' s';$('#value').textContent=view.text;$('#note').textContent=view.note;
 $('#truth').textContent=(f.truth>0?'+':'')+String(f.truth).replace('-','−')+' %';
 $('#phase').textContent=!f.eligible?'Signal GPS perdu':i>=154?'Retour du GPS · plat':f.truth>0?'Montée simulée':f.truth<0?'Descente simulée':'Départ sur le plat';
 document.body.dataset.frame=String(i++);
 if(i===rows.length){stop();ended=true;button.textContent='Rejouer';$('#phase').textContent='Simulation terminée';}
}
button.addEventListener('click',()=>{
 if(timer!==null){stop();button.textContent='Reprendre';return;}
 if(!i||ended)reset();
 button.textContent='Pause';timer=setInterval(step,100);step();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&timer!==null){stop();button.textContent='Reprendre';}});
window.addEventListener('resize',plot);plot();button.textContent='Démarrer la simulation';button.disabled=false;
