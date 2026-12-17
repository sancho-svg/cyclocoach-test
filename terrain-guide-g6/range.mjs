// Banc de régulation indépendant. Entrées fictives à 1 Hz, pente déjà estimée.
export const bands=['descente','0 %','1–2 %','3–4 %','5–6 %','7–8 %','9–10 %','11 % et plus'];
// Démonstration uniquement, ne constitue pas une prescription sportive personnelle.
export const grid=Object.freeze([null,[93,96],[93,96],[91,94],[89,91],[87,89],[84,87],[82,85]].map(x=>x&&Object.freeze(x)));
export const params=Object.freeze({margin:2,window:5,persistence:8,stableSlope:3,repeat:60});
export const bandOf=p=>!Number.isFinite(p)||Math.abs(p)>25?null:p<-.5?0:p<.5?1:p<2.5?2:p<4.5?3:p<6.5?4:p<8.5?5:p<10.5?6:7;
export const validRange=r=>Array.isArray(r)&&r.length===2&&r.every(x=>Number.isInteger(x)&&x>0&&x<=220)&&r[0]<r[1];
export const wording=r=>validRange(r)?`Attention, fréquence de pédalage entre ${r[0]} et ${r[1]}.`:null;
export function zone(r,c,m=2){if(!validRange(r)||!Number.isFinite(c)||c<=0||c>220)return 'inconnue';return c<r[0]-m?'hors basse':c>r[1]+m?'hors haute':c<r[0]||c>r[1]?'tolérance':'idéale';}
const emptyCounts=()=>Array.from({length:8},()=>({ideal:0,tolerance:0,outside:0,unknown:0}));
export function initial(){return {t:0,band:null,pending:null,pendingSince:null,key:null,samples:[],direction:null,offSince:null,lastNotice:-Infinity,counts:emptyCounts(),unknown:0,nonPedaling:0,transition:0,unlocated:0,missing:0,last:null};}
export function step(prev,f,prescription=grid,version='DEMO-1'){
 if(!Number.isInteger(f.t)||f.t<=prev.t)throw new Error('Horodatage fictif invalide');
 const s={...prev,t:f.t,samples:[...prev.samples],counts:prev.counts.map(x=>({...x}))};
 const contiguous=f.t-prev.t===1;
 if(!contiguous){s.missing+=f.t-prev.t;s.band=null;s.pending=null;s.pendingSince=null;s.key=null;s.samples=[];s.direction=null;s.offSince=null;}
 const raw=f.gps===true?bandOf(f.slope):null;
 if(raw===null){s.band=null;s.pending=null;s.pendingSince=null;}
 else if(raw!==s.band){s.band=null;if(s.pending!==raw){s.pending=raw;s.pendingSince=f.t;}if(f.t-s.pendingSince>=params.stableSlope){s.band=raw;s.pending=null;s.pendingSince=null;}}
 else {s.pending=null;s.pendingSince=null;}
 const ready=raw!==null&&raw===s.band&&s.pending===null;
 const r=ready&&validRange(prescription?.[raw])?[...prescription[raw]]:null;
 const key=r?JSON.stringify([version,raw,r]):null;
 const c=f.cadence;
 const moving=f.motion==='pedalage';
 const valid=moving&&f.cadFresh===true&&Number.isFinite(c)&&c>0&&c<=220;
 const context=f.safe===true;
 const same=key!==null&&key===prev.key&&contiguous;
 if(!same||!valid||!context)s.samples=[];
 s.key=key;
 // Un intervalle (t-1,t] n'est classé que sur continuité et cible identique.
 if(contiguous){if(f.motion==='arret'||f.motion==='roue libre')s.nonPedaling++;
 else if(raw===null)s.unlocated++;
 else if(!ready)s.transition++;
 else if(!r||!valid||!same){s.counts[raw].unknown++;s.unknown++;}
 else{const z=zone(r,c);s.counts[raw][z==='idéale'?'ideal':z==='tolérance'?'tolerance':'outside']++;}}
 // Six mesures renouvelées couvrent cinq secondes révolues ; moyenne des cinq dernières.
 if(key&&valid&&context){s.samples.push({t:f.t,c});s.samples=s.samples.slice(-6);}
 const mean=s.samples.length===6&&s.samples.at(-1).t-s.samples[0].t===5?s.samples.slice(1).reduce((a,b)=>a+b.c,0)/5:null;
 const z=zone(r,mean);const direction=z==='hors basse'?'basse':z==='hors haute'?'haute':null;
 if(!direction||!same||prev.direction!==direction)s.offSince=direction?f.t:null;
 s.direction=direction;
 let candidate=null;
 if(direction&&f.t-s.offSince>=params.persistence&&f.t-s.lastNotice>=params.repeat){candidate={type:'cadence',text:wording(r),key,direction,t:f.t};s.lastNotice=f.t;}
 s.last={t:f.t,raw,band:ready?raw:null,range:r,tolerance:r?[r[0]-2,r[1]+2]:null,key,cadence:valid?c:null,mean,zone:z,direction,context,candidate,motion:f.motion};return s;
}
// À utiliser avant diffusion; un même texte ne suffit pas à identifier un épisode.
export function eligible(m,last){return !!(m&&last&&m.type==='cadence'&&last.context&&m.key===last.key&&m.direction===last.direction&&last.direction&&last.motion==='pedalage'&&m.text===wording(last.range)&&last.t>=m.t&&last.t-m.t<=10);}
export const frame=(t,slope=0,cadence=94,extra={})=>({t,slope,cadence,gps:true,cadFresh:true,motion:'pedalage',safe:true,...extra});
export const series=(n,slope=0,cad=94,start=1)=>Array.from({length:n},(_,i)=>frame(start+i,slope,typeof cad==='function'?cad(i):cad));
export const scenarios=[
 {name:'Plat : fluctuations naturelles 95–98',frames:series(40,0,i=>[95,96,97,95,98,96][i%6]),expected:[]},
 {name:'Plat : cadence trop élevée persistante',frames:series(40,0,101),expected:['Attention, fréquence de pédalage entre 93 et 96.']},
 {name:'Montée 5 % : cadence trop basse persistante',frames:series(40,5,84),expected:['Attention, fréquence de pédalage entre 89 et 91.']},
 {name:'Montée : retour à la tolérance',frames:[...series(12,5,84),...series(28,5,87,13)],expected:[]},
 {name:'Changement de pente : ancienne consigne annulée',frames:[...series(15,0,85),...series(25,5,90,16)],expected:[]},
 {name:'Perte de cadence : silence',frames:[...series(12,5,84),...Array.from({length:28},(_,i)=>frame(i+13,5,null,{cadFresh:false}))],expected:[]},
 {name:'Descente en roue libre : silence',frames:Array.from({length:40},(_,i)=>frame(i+1,-5,0,{motion:'roue libre'})),expected:[]},
 {name:'Frontière 6,5 % oscillante : silence',frames:[...series(10,5,90),...Array.from({length:30},(_,i)=>frame(i+11,i%2?6.49:6.51,90))],expected:[]},
];
export function simulate(frames,g=grid,v='DEMO-1'){let s=initial(),history=[];for(const f of frames){s=step(s,f,g,v);history.push(s.last);}return {state:s,history,notices:history.flatMap(x=>x.candidate?[x.candidate]:[])};}
export function tests(){const cases=[];const add=(n,f)=>cases.push([n,f]);const last=(f,g)=>simulate(f,g).state.last;
 for(const [p,b] of [[-25,0],[-.51,0],[-.5,1],[0,1],[.49,1],[.5,2],[2.49,2],[2.5,3],[4.5,4],[6.5,5],[8.5,6],[10.5,7],[25,7],[null,null],[26,null]])add(`Classe continue : ${p} → ${b}`,()=>bandOf(p)===b);
 for(const [c,z] of [[90,'hors basse'],[91,'tolérance'],[92,'tolérance'],[93,'idéale'],[94,'idéale'],[96,'idéale'],[97,'tolérance'],[98,'tolérance'],[99,'hors haute'],[null,'inconnue'],[0,'inconnue']])add(`Zone 93–96 à ${c} : ${z}`,()=>zone([93,96],c)===z);
 for(let b=1;b<8;b++){const p=[-2,0,1,3,5,7,9,11][b];add(`Prescription complète catégorie ${bands[b]}`,()=>String(last(series(20,p,90)).range)===String(grid[b]));}
 add('Descente non prescrite : aucune cible',()=>last(series(20,-3,90)).range===null);
 add('Descente prescrite : cible possible en contexte autorisé',()=>String(last(series(20,-3,90),[[90,94],...grid.slice(1)]).range)==='90,94');
 add('Pente non stabilisée : aucune cible',()=>last(series(3)).range===null);
 add('Pente stable après trois secondes révolues',()=>String(last(series(4)).range)==='93,96');
 add('Moyenne absente avant cinq secondes révolues',()=>last(series(8)).mean===null);
 add('Moyenne disponible à neuf secondes',()=>last(series(9)).mean===94);
 add('Moyenne cinq dernières valeurs',()=>last(series(9,0,i=>90+i)).mean===96);
 add('Aucun déclenchement avant huit secondes hors tolérance',()=>simulate(series(16,0,101)).notices.length===0);
 add('Déclenchement à 17 s, huit secondes après première moyenne',()=>simulate(series(17,0,101)).notices[0]?.t===17);
 add('Même phrase pour écart haut et bas',()=>simulate(series(40,0,80)).notices[0]?.text===simulate(series(40,0,101)).notices[0]?.text);
 add('Sens distinct malgré texte identique',()=>simulate(series(40,0,80)).notices[0]?.direction==='basse'&&simulate(series(40,0,101)).notices[0]?.direction==='haute');
 add('Anti-répétition 60 secondes',()=>simulate(series(100,0,101)).notices.map(x=>x.t).join(',')==='17,77');
 add('Tolérance exacte haute 98 silencieuse',()=>simulate(series(40,0,98)).notices.length===0);
 add('Tolérance exacte basse 91 silencieuse',()=>simulate(series(40,0,91)).notices.length===0);
 add('Sécurité inconnue : silence',()=>simulate(series(40,0,101).map(f=>({...f,safe:null}))).notices.length===0);
 add('Zéro jamais moyenné en pédalage',()=>last([...series(20),frame(21,0,0)]).mean===null);
 add('GPS perdu : cible et moyenne supprimées',()=>{let x=last([...series(20),frame(21,0,94,{gps:false})]);return x.range===null&&x.mean===null;});
 add('Trou temporel : pas de remplissage',()=>{let x=simulate([...series(20),frame(25)]).state;return x.missing===5&&x.last.mean===null;});
 add('Nouvelle prescription réinitialise moyenne',()=>{let s=simulate(series(20)).state;return step(s,frame(21),grid,'V2').last.mean===null;});
 add('Prescription invalide : aucune cible',()=>last(series(20),[null,[96,93],...grid.slice(2)]).range===null);
 add('Dynamique : plage alternative',()=>simulate(series(40,0,100),[null,[81,85],...grid.slice(2)]).notices[0]?.text==='Attention, fréquence de pédalage entre 81 et 85.');
 add('Vérification avant diffusion : écart encore présent',()=>{let x=simulate(series(20,0,101));return eligible(x.notices[0],x.state.last);});
 add('Vérification avant diffusion : expiration',()=>{let x=simulate(series(40,0,101));return !eligible(x.notices[0],x.state.last);});
 add('Vérification avant diffusion : texte altéré',()=>{let x=simulate(series(20,0,101));return !eligible({...x.notices[0],text:'autre'},x.state.last);});
 add('Vérification avant diffusion : inversion de sens',()=>{let x=simulate(series(20,0,101));return !eligible({...x.notices[0],direction:'basse'},x.state.last);});
 add('Vérification avant diffusion : changement de pente',()=>{let x=simulate(series(20,0,101));return !eligible(x.notices[0],step(x.state,frame(21,5,90)).last);});
 add('Mesure de temps : idéal et tolérance séparés',()=>{let x=simulate([...series(20),...series(10,0,97,21)]).state;return x.counts[1].ideal===16&&x.counts[1].tolerance===10&&x.counts[1].outside===0;});
 add('Mesure de temps : manque signal séparé',()=>{let x=simulate([...series(20),frame(21,0,null,{cadFresh:false})]).state;return x.counts[1].unknown===2;});
 add('Mesure de temps : roue libre séparée',()=>simulate([frame(1,0,0,{motion:'roue libre'})]).state.nonPedaling===1);
 add('Comptabilité temporelle exhaustive des intervalles',()=>{let s=simulate([...series(20),frame(25),...series(15,5,84,26)]).state;return s.counts.reduce((n,x)=>n+x.ideal+x.tolerance+x.outside+x.unknown,0)+s.nonPedaling+s.transition+s.unlocated+s.missing===s.t;});
 add('Pente inconnue : durée séparée',()=>simulate([frame(1,0,94,{gps:false})]).state.unlocated===1);
 add('Retour sur ancienne pente : nouvelle stabilisation',()=>{let s=simulate(series(20)).state;s=step(s,frame(21,5,90));return step(s,frame(22,0,94)).last.range===null;});
 add('Prescription absente : silence',()=>simulate(series(40,0,101),null).notices.length===0);
 for(const sc of scenarios)add('Scénario complet : '+sc.name,()=>JSON.stringify(simulate(sc.frames).notices.map(x=>x.text))===JSON.stringify(sc.expected));
 return cases.map(([name,fn])=>{try{return {name:'SIM2.3D1 — '+name,ok:!!fn()};}catch(e){return {name:'SIM2.3D1 — '+name,ok:false,error:String(e)};}});
}
