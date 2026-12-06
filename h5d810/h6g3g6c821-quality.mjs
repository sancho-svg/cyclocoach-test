export const RULES='C821-v1';
const units={time:'s',distance:'m',speed:'m/s',hr:'bpm',cadence:'rpm',altitude:'m',gps:'deg'};
const metrics=['distance','speed','hr','cadence','altitude','gps','slope','vam','vamHr','cadenceSlope','pedalVam','cadenceVam'];
const limits={speed:[0,40],hr:[30,240],cadence:[0,220],altitude:[-500,9000],distance:[0,2000000]};
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const clone=x=>JSON.parse(JSON.stringify(x));
const hav=(a,b)=>{const r=Math.PI/180,dlat=(b.lat-a.lat)*r,dlon=(b.lon-a.lon)*r;const h=Math.sin(dlat/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dlon/2)**2;return 6371000*2*Math.asin(Math.min(1,Math.sqrt(h)));};
export const names={clean:'Montée régulière',intermittent:'FC intermittente',cadenceMissing:'Cadence absente',coasting:'Arrêt et roue libre',gpsJump:'Saut GPS',altJump:'Saut altimétrique',clock:'Chronologie anormale',gap:'Lacune temporelle',frozen:'Mesures possiblement figées',distance:'Distance incohérente',units:'Unités non conformes',indoor:'Home trainer sans GPS',invalid:'Mesures hors limites',partial:'Séance partiellement exploitable',converted:'Conversion cohérente km/h',unknownUnit:'Unité inconnue',steady:'Cadence régulière seule',variable:'Cadence figée avec effort variable',indoorVirtual:'Home trainer avec altitude virtuelle',crossCheck:'Vitesse et distance discordantes'};
export function fixture(kind='clean'){
 if(!(kind in names))throw Error('Scénario inconnu');
 const d={format:'C82-fiction-v1',kind:'route',units:{...units},samples:Array.from({length:16},(_,i)=>({t:i*5,distance:i*25,speed:5,hr:135+i%7,cadence:89+i%4,altitude:100+i*1.5,lat:49.1+i*0.000225,lon:0.2,motion:'moving'}))};
 const s=d.samples;
 switch(kind){case'intermittent':for(let i=4;i<9;i++)s[i].hr=null;break;case'cadenceMissing':s.forEach(x=>x.cadence=null);break;case'coasting':for(let i=4;i<=6;i++){s[i].motion='coasting';s[i].cadence=0;}for(let i=10;i<=12;i++){s[i].motion='stopped';s[i].cadence=0;s[i].speed=0;s[i].distance=s[9].distance;s[i].lat=s[9].lat;s[i].altitude=s[9].altitude;}for(let i=13;i<s.length;i++){s[i].distance-=75;s[i].lat-=0.000675;s[i].altitude-=4.5;}break;case'gpsJump':s[7].lat+=0.1;break;case'altJump':s[7].altitude+=180;break;case'clock':s[5].t=s[4].t;s[8].t=s[7].t-1;break;case'gap':for(let i=8;i<s.length;i++)s[i].t+=60;break;case'frozen':s.forEach(x=>{x.hr=140;x.cadence=90;});break;case'distance':s[7].distance+=2000;break;case'units':d.units.speed='km/h';break;case'indoor':d.kind='indoor';s.forEach(x=>{x.lat=null;x.lon=null;x.altitude=null;});break;case'invalid':s[4].hr=250;s[5].cadence=-2;s[6].speed=80;s[7].lat=95;break;case'partial':s.forEach(x=>{x.hr=null;x.altitude=null;});s[7].lat+=.1;break;case'converted':d.units.speed='km/h';s.forEach(x=>x.speed=18);break;case'unknownUnit':d.units.speed='inconnue';break;case'steady':s.forEach(x=>x.cadence=90);break;case'variable':s.forEach((x,i)=>{x.cadence=90;x.altitude=100+i*i*.15;});break;case'indoorVirtual':d.kind='indoor';s.forEach(x=>{x.lat=null;x.lon=null;});break;case'crossCheck':s[7].speed=20;break;}
 return d;
}
export function assess(input,manual=[]){
 if(!input||input.format!=='C82-fiction-v1'||!['route','indoor'].includes(input.kind)||!Array.isArray(input.samples)||input.samples.length<2||input.samples.length>20000||!input.units||input.samples.some(x=>!x||typeof x!=='object'||Array.isArray(x)))throw Error('Format normalisé fictif invalide');
 if(input.units.time!=='s')throw Error('Unité de temps non conforme');
 const raw=input;input={...input,units:{...input.units},samples:input.samples.map(x=>({...x}))};const conversions=[];if(input.units.speed==='km/h'){input.units.speed='m/s';for(const x of input.samples)if(finite(x.speed))x.speed/=3.6;conversions.push('Vitesse : km/h → m/s (÷ 3,6), copie de travail uniquement');}
 const s=input.samples,rows=s.map((x,i)=>({i,t:finite(x.t)?x.t:null,motion:['moving','coasting','stopped'].includes(x.motion)?x.motion:'unknown',flags:{},slope:null,vam:null,vamHr:null,pedalVam:null}));
 const flag=(r,k,state,reason)=>{const prev=r.flags[k];const rank={valid:0,missing:1,suspect:2,excluded:3};if(!prev||rank[state]>rank[prev.state])r.flags[k]={state,reasons:[reason]};else if(state===prev.state&&!prev.reasons.includes(reason))prev.reasons.push(reason);};
 const ok=(r,k)=>r.flags[k]?.state==='valid';
 const warnings=[];const manualKeys=new Set();if(!Array.isArray(manual))throw Error('Exclusions invalides');for(const v of manual){if(!v||!Number.isInteger(v.index)||!s[v.index]||!['hr','cadence','speed','altitude','distance','gps'].includes(v.metric))throw Error('Exclusion invalide');manualKeys.add(v.index+':'+v.metric);}
 for(let i=0;i<s.length;i++){
  const x=s[i],r=rows[i];
  for(const k of Object.keys(limits)){const v=x[k],u=input.units[k];if(u!==units[k])flag(r,k,'excluded','Unité non conforme');else if(v==null)flag(r,k,'missing','Mesure absente');else if(!finite(v)||v<limits[k][0]||v>limits[k][1])flag(r,k,'excluded','Valeur hors limites de contrôle');else flag(r,k,'valid','Mesure disponible');}
  if(input.units.gps!=='deg')flag(r,'gps','excluded','Unité GPS non conforme');else if(x.lat==null&&x.lon==null)flag(r,'gps','missing','Position absente');else if(!finite(x.lat)||!finite(x.lon)||Math.abs(x.lat)>90||Math.abs(x.lon)>180)flag(r,'gps','excluded','Coordonnées invalides');else flag(r,'gps','valid','Position disponible');
  for(const k of ['hr','cadence','speed','altitude','distance','gps'])if(manualKeys.has(i+':'+k))flag(r,k,'excluded','Exclusion manuelle dans la couche dérivée');
  if(r.motion==='stopped'&&ok(r,'speed')&&x.speed>1)flag(r,'speed','suspect','Arrêt déclaré incohérent avec vitesse');
  if(r.motion==='stopped'&&ok(r,'cadence')&&x.cadence>0)flag(r,'cadence','suspect','Arrêt déclaré incohérent avec cadence');
  if(r.motion==='moving'&&ok(r,'cadence')&&x.cadence===0)flag(r,'cadence','suspect','Zéro mesuré en déplacement, roue libre non confirmée');
  if(r.motion==='coasting'&&ok(r,'cadence')&&x.cadence>0)flag(r,'cadence','suspect','Roue libre déclarée incohérente');
  if(r.motion==='unknown')for(const k of ['speed','cadence'])if(ok(r,k))flag(r,k,'suspect','État de mouvement inconnu');
 }
 // Les deux horodatages d'une paire non croissante sont ambigus : isoler les deux et leurs intervalles voisins.
 const badClock=new Set(),clockPairs=[];
 for(let i=0;i<s.length;i++)if(!finite(s[i].t)||s[i].t<0)badClock.add(i);
 for(let i=1;i<s.length;i++)if(finite(s[i-1].t)&&finite(s[i].t)&&s[i].t<=s[i-1].t){badClock.add(i-1);badClock.add(i);clockPairs.push(i);}
 const clockPairSet=new Set(clockPairs);
 const edges=rows.map(()=>({valid:false,reason:'Pas d’intervalle',dt:null,rawDt:null,dd:null,da:null,distanceConflict:false,gpsConflict:false}));
 for(let i=1;i<s.length;i++){
  const a=s[i-1],b=s[i],r=rows[i],p=rows[i-1],e=edges[i],dt=finite(a.t)&&finite(b.t)?b.t-a.t:null;e.rawDt=dt;
  if(clockPairSet.has(i)||dt===null||dt<=0){e.reason='Chronologie non croissante ou invalide';continue;}
  if(badClock.has(i)||badClock.has(i-1)){e.reason='Voisinage d’horodatage douteux';continue;}
  if(dt>15){e.reason='Lacune temporelle > 15 s';continue;}
  e.valid=true;e.reason='Intervalle continu';e.dt=dt;
  if(ok(p,'distance')&&ok(r,'distance')){const dd=b.distance-a.distance;if(dd<0||dd/dt>40){flag(r,'distance','suspect','Distance cumulée incohérente');}else e.dd=dd;}
  if(ok(p,'gps')&&ok(r,'gps')&&hav(a,b)/dt>45)flag(r,'gps','suspect','Saut GPS probable');
  if(ok(p,'altitude')&&ok(r,'altitude')){const da=b.altitude-a.altitude;if(Math.abs(da)/dt>5)flag(r,'altitude','suspect','Saut altimétrique probable');else e.da=da;}
 }
 // Contrôles croisés conservateurs : une discordance n'identifie pas la source fautive.
 // Le GPS fournit une corde et non la longueur réellement parcourue : vérifier uniquement l'excès de déplacement GPS.
 for(let i=1;i<s.length;i++){
  const a=s[i-1],b=s[i],p=rows[i-1],r=rows[i],e=edges[i];if(!e.valid)continue;
  if(!ok(p,'distance')||!ok(r,'distance'))e.dd=null;
  if(!ok(p,'altitude')||!ok(r,'altitude'))e.da=null;
  if(e.dd!==null&&p.motion===r.motion&&['moving','coasting'].includes(r.motion)&&ok(p,'speed')&&ok(r,'speed')){
   const expected=(a.speed+b.speed)/2*e.dt;
   if(Math.abs(e.dd-expected)>Math.max(10,0.5*Math.max(e.dd,expected))){e.distanceConflict=true;warnings.push({i,metric:'speed',reason:'Discordance vitesse/distance : source indéterminée'});}
  }
  if(input.kind==='route'&&e.dd!==null&&ok(p,'gps')&&ok(r,'gps')&&hav(a,b)>e.dd+Math.max(20,e.dd*.5)){e.gpsConflict=true;warnings.push({i,metric:'gps',reason:'Déplacement GPS supérieur à la distance : source indéterminée'});}
 }
 // Détecter les plateaux, sans confondre régularité et panne. Un plateau isolé avec contexte stable reste une alerte informative.
 const plateaus=[];
 for(const k of ['hr','cadence']){let start=0;for(let i=1;i<=s.length;i++){const same=i<s.length&&edges[i].valid&&rows[i].motion==='moving'&&rows[i-1].motion==='moving'&&ok(rows[i],k)&&ok(rows[i-1],k)&&s[i][k]===s[i-1][k];if(same)continue;if(i-start>=2&&s[i-1].t-s[start].t>=60){
  const chunk=s.slice(start,i),other=k==='hr'?'cadence':'hr';const paired=chunk.every((x,j)=>ok(rows[start+j],other)&&x[other]===chunk[0][other]);
  const speeds=chunk.filter((x,j)=>ok(rows[start+j],'speed')).map(x=>x.speed);const slopes=edges.slice(start+1,i).filter(e=>e.dd>=5&&e.da!==null).map(e=>100*e.da/e.dd);
  const spread=a=>a.length>1?Math.max(...a)-Math.min(...a):0;const varying=spread(speeds)>=2||spread(slopes)>=3;
  const suspect=paired||varying;const reason=suspect?'Valeur constante ≥ 60 s avec indice complémentaire : panne possible, non certaine':'Valeur constante ≥ 60 s : régularité possible, vigilance';
  plateaus.push({metric:k,first:start,last:i-1,duration:s[i-1].t-s[start].t,level:suspect?'suspect':'vigilance',reason});
 }start=i;}}
 for(const v of plateaus)if(v.level==='suspect')for(let j=v.first;j<=v.last;j++)if(ok(rows[j],v.metric))flag(rows[j],v.metric,'suspect',v.reason);
 for(let i=0;i<s.length;i++){
  const r=rows[i],p=rows[i-1],e=edges[i],x=s[i];
  for(const k of ['slope','vam','vamHr','cadenceSlope','pedalVam','cadenceVam'])flag(r,k,'missing','Indicateur non calculable');
  if(e.distanceConflict||e.gpsConflict){for(const k of ['slope','vam','vamHr','cadenceSlope','pedalVam','cadenceVam'])flag(r,k,'suspect','Discordance entre mesures : calcul suspendu');continue;}
  if(!e.valid||!p||!ok(r,'distance')||!ok(p,'distance')||!ok(r,'altitude')||!ok(p,'altitude')||e.dd===null||e.da===null||e.dd<5)continue;
  const slope=100*e.da/e.dd;if(Math.abs(slope)>40){flag(r,'slope','suspect','Pente locale improbable');continue;}
  r.slope=slope;r.flags.slope={state:'valid',reasons:['Distance et altitude continues']};
  const pedaling=r.motion==='moving'&&p.motion==='moving';
  if(slope>0&&e.da>0){r.vam=e.da/e.dt*3600;r.flags.vam={state:'valid',reasons:['Montée géométrique mesurée']};if(pedaling){r.pedalVam=r.vam;r.flags.pedalVam={state:'valid',reasons:['Montée en pédalage continu déclaré']};if(ok(r,'hr')&&ok(p,'hr')){r.vamHr=r.vam/((x.hr+s[i-1].hr)/2);r.flags.vamHr={state:'valid',reasons:['VAM en pédalage et FC valides']};}if(ok(r,'cadence')&&ok(p,'cadence')&&x.cadence>0&&s[i-1].cadence>0)r.flags.cadenceVam={state:'valid',reasons:['Cadence et VAM en pédalage valides']};}}
  if(pedaling&&ok(r,'cadence')&&ok(p,'cadence')&&ok(r,'speed')&&ok(p,'speed')&&x.cadence>0&&s[i-1].cadence>0){r.flags.cadenceSlope={state:'valid',reasons:['Pente, cadence et vitesse valides']};}
 }
 const summary=Object.fromEntries(metrics.map(k=>[k,{valid:0,missing:0,suspect:0,excluded:0}]));
 for(const r of rows)for(const k of metrics)summary[k][r.flags[k].state]++;
 const rawMetrics=['distance','speed','hr','cadence','altitude','gps'];
 const timeReliable=badClock.size===0;const totalSeconds=timeReliable?s.at(-1).t-s[0].t:null;
 const byMetric=Object.fromEntries(metrics.map(k=>{const seconds=edges.reduce((n,e,i)=>n+(e.valid&&ok(rows[i],k)&&(!rawMetrics.includes(k)||ok(rows[i-1],k))&&(!['distance','speed','slope','vam','pedalVam','vamHr','cadenceSlope','cadenceVam'].includes(k)||!e.distanceConflict&&!e.gpsConflict)?e.dt:0),0);return [k,{...summary[k],coverage:Math.round(summary[k].valid/s.length*100),usable:summary[k].valid>0,seconds,durationCoverage:totalSeconds>0?Math.round(seconds/totalSeconds*1000)/10:null}];}));
 const distanceVerified=edges.slice(1).every((e,i)=>e.valid&&e.dd!==null&&!e.distanceConflict&&!e.gpsConflict&&ok(rows[i],'distance')&&ok(rows[i+1],'distance'));
 const verifiedMeters=edges.slice(1).reduce((n,e)=>n+(e.valid&&e.dd!==null&&!e.distanceConflict&&!e.gpsConflict?e.dd:0),0);
 const distanceSummary={verifiedMeters,complete:distanceVerified,eligibleForFullTotal:distanceVerified,sourceKind:input.kind,scope:'Distance cumulée fictive ; aucune certification des totaux FIT réels',rawEndMinusStart:finite(raw.samples.at(-1).distance)&&finite(raw.samples[0].distance)&&raw.units.distance==='m'?raw.samples.at(-1).distance-raw.samples[0].distance:null};
 const candidates=rows.filter((r,i)=>i>0&&edges[i].valid&&r.motion==='moving'&&rows[i-1].motion==='moving'&&ok(r,'cadenceSlope')&&r.slope>=0);
 const eligibility={cadenceVam:{intervals:rows.filter(r=>ok(r,'cadenceVam')).length,eligible:rows.filter(r=>ok(r,'cadenceVam')).length>=3,reason:'Au moins 3 intervalles de montée en pédalage avec cadence et VAM valides ; seuil expérimental'},cadenceSpeed:{intervals:candidates.length,eligible:candidates.length>=3,reason:'Au moins 3 intervalles de montée/plat continus avec pente, cadence et vitesse valides ; seuil expérimental'},vamHr:{intervals:rows.filter(r=>ok(r,'vamHr')).length,eligible:rows.filter(r=>ok(r,'vamHr')).length>=3,reason:'Au moins 3 intervalles valides de montée et FC ; seuil expérimental'}};
 return {rules:RULES,count:s.length,byMetric,edges,rows,eligibility,plateaus,warnings,conversions,timeReliable,totalSeconds,distanceSummary,sourceKind:input.kind,clockPairs,manualExclusions:clone(manual),motion:Object.fromEntries(['moving','coasting','stopped','unknown'].map(m=>[m,rows.filter(r=>r.motion===m).length])),issues:rows.flatMap(r=>Object.entries(r.flags).filter(([k,v])=>!['slope','vam','vamHr','cadenceSlope','pedalVam','cadenceVam'].includes(k)&&['suspect','excluded'].includes(v.state)).map(([k,v])=>({i:r.i,t:r.t,metric:k,...v}))),gaps:edges.slice(1).filter(e=>!e.valid).length};
}
export function canonical(x){return JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);}
export function compareNormalized(a,b){if(canonical(a)===canonical(b))return 'identique-normalisé';if(a?.samples?.length===b?.samples?.length&&a?.kind===b?.kind&&a?.samples?.length>=2&&a.samples.every((x,i)=>x.t===b.samples[i].t&&x.distance===b.samples[i].distance))return 'variante-à-confirmer';return 'distinct-ou-indéterminé';}
export function recheck(source,derived){return assess(source,derived);}
