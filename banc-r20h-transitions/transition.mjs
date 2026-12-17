// Diagnostic de pente arrière uniquement. Temps en ms, distance et altitude en mètres.
const finite=Number.isFinite;
const empty=reason=>({value:null,spanM:null,reason,changing:false,approximate:true,qualified:false,target:null,voiceAllowed:false,navigationAuthorized:false,productionApproved:false});
function at(points,d){
 for(let i=points.length-1;i>0;i--){
  const a=points[i-1],b=points[i];
  if(a.d<=d&&d<=b.d)return a.z+(b.z-a.z)*(d-a.d)/(b.d-a.d);
 }
 return null;
}
function slope(points,width,offset=0){
 const end=points.at(-1).d-offset,start=end-width;
 if(start<points[0].d)return null;
 const n=points.filter(p=>p.d>=start&&p.d<=end).length;
 if(n<4)return null;
 // Médiane de cinq cordes qui occupent chacune 80 % de la fenêtre.
 const slopes=[];
 for(let i=0;i<5;i++){
  const a=at(points,start+width*i/20),b=at(points,end-width*(4-i)/20);
  if(!finite(a)||!finite(b))return null;
  slopes.push(125*(b-a)/width);
 }
 slopes.sort((a,b)=>a-b);
 return {value:slopes[2],spread:slopes[3]-slopes[1]};
}
const strongReverse=(a,b)=>a*b<0&&Math.abs(a)>=.5&&Math.abs(b)>=.5;
export class TransitionMonitor{
 #points=[];#clock=-Infinity;#time=-Infinity;#out=empty('start');
 #votes=0;#sign=0;#until=-Infinity;#previous=null;#accepted=-Infinity;
 #clear(reason){
  this.#points=[];this.#votes=0;this.#sign=0;this.#until=-Infinity;this.#previous=null;
  this.#out=empty(reason);return {...this.#out};
 }
 #tick(now){
  if(!finite(now)||now<0||now<this.#clock)return false;
  this.#clock=now;return true;
 }
 read(now){
  if(!this.#tick(now))return this.#clear('clock');
  if(now-this.#time>4000)return this.#clear('expired');
  return {...this.#out};
 }
 observe(f,now){
  if(!this.#tick(now))return this.#clear('clock');
  if(!f||f.eligible!==true||f.verticalAccuracy!==null||!finite(f.d)||f.d<0||!finite(f.z)||f.z<=-1000||f.z>10000||
   !finite(f.t)||f.t<0||f.t<=this.#time||f.t>now||now-f.t>4000)return this.#clear('invalid');
  const p={d:f.d,z:f.z,t:f.t},q=this.#points.at(-1);this.#time=p.t;
  if(q){
   const dt=(p.t-q.t)/1000,dd=p.d-q.d;
   if(dt<.2||dt>4||dd<1.5*dt||dd>25*dt||dd>35||Math.abs(p.z-q.z)>.30*dd+1.5)this.#clear('gap');
  }
  const points=this.#points;points.push(p);
  while(points.length>2&&(p.d-points[1].d>205||p.t-points[0].t>150000||points.length>512))points.shift();
  const base=slope(points,100);
  if(!base||base.spread>1.5||Math.abs(base.value)>25){
   this.#previous=null;this.#votes=0;this.#until=-Infinity;
   this.#out=empty(!base?'insufficient':'noisy');return {...this.#out};
  }
  const recent=slope(points,60),old=slope(points,60,60);
  // Le détecteur n'est jamais utilisé pour donner une consigne.
  const delta=recent&&old&&recent.spread<=1.5&&old.spread<=1.5?recent.value-old.value:0;
  const sign=Math.abs(delta)>=1.5?Math.sign(delta):0;
  this.#votes=sign===0?0:sign===this.#sign?this.#votes+1:1;this.#sign=sign;
  if(this.#votes>=2)this.#until=p.t+3000;
  const changing=p.t<=this.#until;
  const longStart=at(points,p.d-200);
  const trail=longStart===null?null:(p.z-longStart)/2;
  const spanM=trail===null?100:200;
  const observed=trail===null?base.value:.55*base.value+.45*trail;
  if(Math.abs(observed)>25||(recent&&strongReverse(recent.value,observed))||
     (trail!==null&&strongReverse(trail,base.value)&&Math.abs(observed)<.75)){
   this.#previous=null;this.#out=empty('reversal');return {...this.#out};
  }
  // Stabiliser les dixièmes uniquement en présence d'une nouvelle estimation compatible.
  const prev=this.#previous;
  const hold=prev!==null&&p.t-this.#accepted<3000&&Math.abs(prev-observed)<=.3&&prev*observed>0&&!(Math.abs(prev)>.5&&Math.abs(observed)<=.5);
  const value=hold?prev:observed;
  if(!hold)this.#accepted=p.t;
  this.#previous=value;
  this.#out={...empty('trailing-estimate'),value,spanM,changing};
  return {...this.#out};
 }
}
export function display(result){
 const missing={text:'—',note:'Pente indisponible',target:null};
 if(result?.reason!=='trailing-estimate'||!finite(result.value)||Math.abs(result.value)>25||
  ![100,200].includes(result.spanM)||result.approximate!==true||result.qualified!==false||result.target!==null||result.productionApproved!==false)return missing;
 const a=Math.abs(result.value);
 return {text:a<.05?'≈ faible':'≈ '+(result.value>0?'+':'−')+a.toFixed(1).replace('.',',')+' %',
  note:(result.changing?'Variation possible · ':'')+(result.spanM===200?'Estimation arrière 100 et 200 m':'Estimation arrière 100 m'),target:null};
}
