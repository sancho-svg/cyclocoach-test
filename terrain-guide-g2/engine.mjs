// Moteur générique de scénario : horloge monotone injectée, observations sans coordonnées exportées.
export const STEPS=[{id:'acquisition',text:'Attends la réception GPS',kind:'ready',seconds:0},{id:'roulage-1',text:'Tu peux partir. Roule normalement.',kind:'moving',seconds:120},{id:'arret-1',text:'Premier arrêt : 30 secondes',kind:'still',seconds:30},{id:'roulage-2',text:'Arrêt observé. Tu peux reprendre.',kind:'moving',seconds:180},{id:'arret-2',text:'Deuxième arrêt : 60 secondes',kind:'still',seconds:60},{id:'suite',text:'Consignes terminées. Poursuis ta sortie.',kind:'free',seconds:0}];
const finite=x=>typeof x==='number'&&Number.isFinite(x);const rad=Math.PI/180;
export function metres(a,b){const p=a.lat*rad,q=b.lat*rad,d=q-p,l=(b.lon-a.lon)*rad;return 12742000*Math.asin(Math.sqrt(Math.min(1,Math.sin(d/2)**2+Math.cos(p)*Math.cos(q)*Math.sin(l/2)**2)));}
export function fixFrom(p,wall){const c=p?.coords,t=p?.timestamp;if(!c||!finite(t)||wall-t>5000||wall-t< -2000||!finite(c.latitude)||!finite(c.longitude)||Math.abs(c.latitude)>90||Math.abs(c.longitude)>180||!finite(c.accuracy)||c.accuracy<=0||c.accuracy>30)return null;return {lat:c.latitude,lon:c.longitude,accuracy:c.accuracy,t,speed:finite(c.speed)&&c.speed>=0&&c.speed<=25?c.speed:null,altitude:finite(c.altitude)?c.altitude:null,altitudeAccuracy:finite(c.altitudeAccuracy)&&c.altitudeAccuracy>=0?c.altitudeAccuracy:null};}
export class Guide{
 constructor(steps=STEPS){this.steps=steps;this.i=0;this.ms=0;this.last=null;this.events=[];this.ended=false;this.lastClass='unknown';}
 get step(){return this.steps[this.i];}
 get remaining(){return Math.max(0,Math.ceil(this.step.seconds-this.ms/1000));}
 advance(t){if(this.i>=this.steps.length-1)return;this.events.push({type:'phase-observee',id:this.step.id,elapsedMs:t});this.i++;this.ms=0;this.last=null;this.lastClass='unknown';this.events.push({type:'consigne',id:this.step.id,elapsedMs:t});}
 observe(t,kind){if(this.ended||!finite(t)||t<0)return;if(this.step.kind==='ready'){if(kind==='ready')this.advance(t);return;}if(this.step.kind==='free')return;const dt=this.last===null?0:t-this.last;const good=kind===this.step.kind;const continuous=dt>0&&dt<=4000&&this.lastClass===kind; if(this.step.kind==='still'&&(!good||!continuous))this.ms=0;if(good&&continuous)this.ms+=dt;this.last=t;this.lastClass=kind;if(this.ms>=this.step.seconds*1000)this.advance(t);}
 gap(t){this.observe(t,'unknown');this.last=null;this.lastClass='unknown';}
}
// La vitesse native est optionnelle. Sans elle, aucun arrêt n'est validé : position imprécise ≠ immobilité.
export class GPSEvidence{
 constructor(){this.last=null;this.anchor=null;this.readyCount=0;this.lastMono=null;this.rejected=0;this.accepted=0;this.errors=0;}
 reset(){this.last=null;this.anchor=null;this.readyCount=0;this.lastMono=null;}
 ingest(p,wall,mono){const f=fixFrom(p,wall);if(!f||this.last&&f.t<=this.last.t){this.rejected++;this.reset();return {kind:'unknown',reason:'position rejetée',sample:null};}const dt=this.last?(f.t-this.last.t)/1000:0;const dist=this.last?metres(this.last,f):null;const gap=!this.last||mono-this.lastMono>4000||dt>4||dt<=0;if(!gap&&dist>25*dt+this.last.accuracy+f.accuracy){this.rejected++;this.reset();return {kind:'unknown',reason:'saut GPS',sample:null};}if(gap){this.anchor=null;this.readyCount=0;}this.accepted++;this.readyCount++;let kind='unknown';const estimated=!gap&&dist!==null?dist/dt*3.6:null;
 if(!gap&&f.accuracy<=15&&f.speed!==null&&f.speed>=1.5&&f.speed<=25)kind='moving';
 if(f.accuracy<=12&&f.speed!==null&&f.speed<=0.4){if(!this.anchor)this.anchor=f;if(metres(this.anchor,f)<=12&&!gap)kind='still';else if(metres(this.anchor,f)>12)this.anchor=f;}else this.anchor=null;
 this.last=f;this.lastMono=mono;return {kind,ready:this.readyCount>=3,reason:kind==='still'?'immobilité compatible GPS':kind==='moving'?'déplacement compatible GPS':'état incertain',sample:{accuracy:f.accuracy,nativeKmh:f.speed===null?null:f.speed*3.6,estimatedKmh:estimated,altitude:f.altitude,altitudeAccuracy:f.altitudeAccuracy,classification:kind,ageMs:wall-f.t}};}
}
