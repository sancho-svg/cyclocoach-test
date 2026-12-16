// R13O: view-only rendering. Sensors and map stay owned by their existing controllers.
const num=Number.isFinite;
export function ascentScene(state){
 const t=state?.target,valid=t&&num(t.low)&&num(t.high)&&t.low>=20&&t.high<=220&&t.high>=t.low;
 const cadence=valid?(t.low===t.high?String(t.low):t.low+'–'+t.high):'—';
 const base={active:false,cadence,profile:'',marker:null,remaining:'',message:'Carte'};
 const c=state?.climb;
 if(state?.mode!=='ascent'||!c||!num(c.remainingM)||c.remainingM<0||!num(c.positionM)||!Array.isArray(c.profile)||c.profile.length<2||c.profile.length>10000)return base;
 const ps=c.profile;
 if(!ps.every((p,i)=>num(p?.m)&&num(p?.ele)&&p.ele>=-500&&p.ele<=9000&&(i===0||p.m>ps[i-1].m)))return base;
 const a=ps[0].m,b=ps.at(-1).m;
 if(c.positionM<a||c.positionM>=b||Math.abs(c.remainingM-(b-c.positionM))>.01)return base;
 let lo=Infinity,hi=-Infinity;for(const p of ps){lo=Math.min(lo,p.ele);hi=Math.max(hi,p.ele)}
 const span=Math.max(hi-lo,10),x=m=>12+276*(m-a)/(b-a),y=e=>110-96*(e-lo)/span;
 let k=1;while(k<ps.length-1&&ps[k].m<c.positionM)k++;
 const p=ps[k-1],q=ps[k],e=p.ele+(q.ele-p.ele)*(c.positionM-p.m)/(q.m-p.m);
 return {active:true,cadence,profile:ps.map((p,i)=>(i?'L':'M')+' '+x(p.m).toFixed(2)+' '+y(p.ele).toFixed(2)).join(' '),marker:{x:x(c.positionM),y:y(e)},remaining:c.remainingM<1000?Math.ceil(c.remainingM)+' m':(Math.ceil(c.remainingM/100)/10).toFixed(1).replace('.',',')+' km',message:'Ascension'};
}
export function paintAscent(document,state){
 const s=ascentScene(state),$=id=>document.getElementById(id);
 $('navigationFrame').dataset.mode=s.active?'ascent':'map';
 $('ascentPanel').hidden=!s.active;
 $('cadenceValue').textContent=s.cadence;
 $('cadenceLabel').textContent=s.cadence==='—'?'Cible indisponible':'tr/min · cible';
 $('profileLine').setAttribute('d',s.profile);
 $('profilePosition').setAttribute('visibility',s.marker?'visible':'hidden');
 if(s.marker){$('profilePosition').setAttribute('cx',String(s.marker.x));$('profilePosition').setAttribute('cy',String(s.marker.y))}
 else{$('profilePosition').removeAttribute('cx');$('profilePosition').removeAttribute('cy')}
 $('remaining').textContent=s.remaining;
 return s;
}
