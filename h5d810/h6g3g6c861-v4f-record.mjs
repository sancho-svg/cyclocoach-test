// Local, one-second snapshots. No BLE, GPS, network or storage access here.
export const COLUMNS=['elapsedMs','utcMs','heartBpm','cadenceRpm','heartLinked','cadenceLinked','heartStatus','cadenceStatus','screenHeld','gapMs'];
const status=v=>!v.linked?'liaison absente':v.valid?'mesure valide':v.detail||'mesure absente';
const value=v=>v.linked&&v.valid&&Number.isFinite(v.value)?Math.round(v.value*10)/10:null;
export class RideRecord {
 constructor({max=43201}={}){this.max=max;this.rows=[];this.startedAt=null;this.last=null;this.startMono=null;this.stoppedAt=null;this.reason=null;this.truncated=false;}
 start(mono,utc){this.rows=[];this.startedAt=utc;this.startMono=mono;this.last=null;this.stoppedAt=null;this.reason=null;this.truncated=false;}
 sample(mono,utc,heart,cadence,held){if(this.startedAt===null||this.stoppedAt!==null||!Number.isFinite(mono)||!Number.isFinite(utc)||mono<this.startMono)return false;const dt=this.last===null?0:mono-this.last;if(this.last!==null&&dt<1000)return false;if(this.rows.length>=this.max){this.truncated=true;return false;}this.rows.push([Math.round(mono-this.startMono),Math.round(utc),value(heart),value(cadence),!!heart.linked,!!cadence.linked,status(heart),status(cadence),!!held,dt>2000?Math.round(dt):0]);this.last=mono;return true;}
 stop(utc,reason){if(this.startedAt!==null&&this.stoppedAt===null){this.stoppedAt=utc;this.reason=reason;}}
 snapshot(){return {startedAt:this.startedAt,stoppedAt:this.stoppedAt,reason:this.reason,truncated:this.truncated,columns:COLUMNS,rows:this.rows};}
}
export function selfTests(){const results=[];const test=(name,fn)=>{try{if(!fn())throw Error('résultat inattendu');results.push({name,ok:true});}catch{results.push({name,ok:false});}};const h={linked:true,valid:true,value:135,detail:'mesurée'},c={linked:true,valid:true,value:90,detail:'mesurée'},idle={linked:true,valid:false,value:90,detail:'aucun tour récent'},lost={linked:false,valid:false,value:90,detail:''},stale={linked:true,valid:false,value:135,detail:'signal perdu'};const r=new RideRecord({max:5});r.start(0,1700000000000);const s=(t,a=h,b=c)=>r.sample(t,1700000000000+t,a,b,true);
 test('Mesures nominales',()=>s(0)&&r.rows[0][2]===135&&r.rows[0][3]===90);
 test('Pas de suréchantillonnage',()=>!s(250)&&r.rows.length===1);
 test('Cadence sans tour : valeur nulle, liaison présente',()=>s(1000,h,idle)&&r.rows[1][3]===null&&r.rows[1][5]&&r.rows[1][7]==='aucun tour récent');
 test('Perte de liaison cadence distincte',()=>s(2000,h,lost)&&!r.rows[2][5]&&r.rows[2][3]===null);
 test('FC périmée non reproduite',()=>s(3000,stale,c)&&r.rows[3][2]===null&&r.rows[3][4]);
 test('Intervalle non observé : pas de remplissage',()=>s(8000)&&r.rows[4][9]===5000&&r.rows.length===5);
 test('Limite de capacité explicite',()=>!s(9000)&&r.truncated&&r.rows.length===5);
 test('Arrêt : aucun nouvel échantillon',()=>{r.stop(1700000010000,'test');return !s(10000)&&r.snapshot().reason==='test';});
 test('Nouvelle session isolée',()=>{r.start(0,1700000020000);return r.rows.length===0&&!r.truncated&&r.stoppedAt===null;});
 test('Horodatage UTC et relatif',()=>r.sample(1000,1700000021000,h,c,true)&&r.rows[0][0]===1000&&r.rows[0][1]===1700000021000);
 return results;}

// Field readiness: historical observation, not a current cadence claim.
export class DuraReadiness {
 constructor(){this.reset();}
 reset(){this.observed=false;}
 update(heart,cadence){if(!heart.linked||!cadence.linked)this.observed=false;else if(heart.valid&&cadence.valid)this.observed=true;return this.observed;}
 canDeclare(heart,cadence){return this.observed&&heart.linked&&heart.valid&&cadence.linked;}
}
export function fieldTests(){const results=[];const test=(name,fn)=>{try{if(!fn())throw Error('résultat inattendu');results.push({name,ok:true});}catch{results.push({name,ok:false});}};const h={linked:true,valid:true},c={linked:true,valid:true},idle={linked:true,valid:false},lost={linked:false,valid:false};
 test('Terrain : liaison seule ne suffit pas',()=>{const r=new DuraReadiness();return !r.update(h,idle)&&!r.canDeclare(h,idle);});
 test('Terrain : deux mesures valides simultanées nécessaires',()=>{const r=new DuraReadiness();return r.update(h,c)&&r.canDeclare(h,c);});
 test('Terrain : arrêt du pédalage après observation autorise déclaration à l’arrêt',()=>{const r=new DuraReadiness();r.update(h,c);return r.update(h,idle)&&r.canDeclare(h,idle);});
 test('Terrain : perte de liaison annule la préparation',()=>{const r=new DuraReadiness();r.update(h,c);r.update(h,lost);return !r.update(h,idle)&&!r.canDeclare(h,idle);});
 test('Terrain : FC périmée empêche déclaration',()=>{const r=new DuraReadiness();r.update(h,c);r.update(idle,c);return !r.canDeclare(idle,c);});
 test('Terrain : nouveau départ efface la preuve précédente',()=>{const r=new DuraReadiness();r.update(h,c);r.reset();return !r.canDeclare(h,c);});
 return results;
}
