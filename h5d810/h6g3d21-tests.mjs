import {timeline,extract,inspect,pilotScore} from './h6g3d21-phases.mjs';
const start=1000000000;
const plan={type:'endurance',A:{minutes:3,blocks:[{name:'Échauffement',minutes:1,hr:[100,120]},{name:'Travail principal',minutes:1,hr:[125,140]},{name:'Retour au calme',minutes:1,hr:[95,115]}]}};
function fixture({pause=0,events=false,seconds=180,hr=i=>i<=60?110:i<=120?130:105,missing=()=>false,cad=90}={}){
 const elapsed=seconds+pause, rows=[];for(let i=0;i<=seconds;i++){const t=start+i+(i>60?pause:0);if(!missing(i))rows.push({global:20,fields:{253:t,3:hr(i),4:cad}});}
 const ev=(t,k)=>({global:21,fields:{253:start+t,0:0,1:k}});
 if(events)rows.push(ev(0,0),...(pause?[ev(60,1),ev(60+pause,0)]:[]),ev(elapsed,4));
 rows.push({global:18,fields:{2:start,7:elapsed*1000,8:seconds*1000}});return rows;
}
function evaluate(m,p=plan){const t=timeline(m);return {source:t.source,seconds:t.seconds,scoredSeconds:t.duration,reconstructed:t.measured,diagnosticOnly:t.diagnosticOnly,phases:extract(t,p)};}
function packed(m){const bytes=[];const schemas={20:[[253,4,134],[3,1,2],[4,1,2]],21:[[253,4,134],[0,1,0],[1,1,0]],18:[[2,4,134],[7,4,134],[8,4,134]]};const ids={20:0,21:1,18:2};for(const [g,fields] of Object.entries(schemas)){bytes.push(64|ids[g],0,0,+g,0,fields.length);for(const f of fields)bytes.push(...f);}for(const x of m){bytes.push(ids[x.global]);for(const [n,size] of schemas[x.global]){const v=x.fields[n]??255;for(let j=0;j<size;j++)bytes.push((v>>>(j*8))&255);}}const a=new Uint8Array(12+bytes.length);const d=new DataView(a.buffer);a[0]=12;a[1]=16;d.setUint32(4,bytes.length,true);a.set([46,70,73,84],8);a.set(bytes,12);return a.buffer;}
export function runTests(){const details=[];const test=(nom,fn)=>{try{details.push({nom,ok:fn()===true});}catch(e){details.push({nom,ok:false,erreur:e.message});}};const refuses=fn=>{try{fn();return false;}catch{return true;}};
 test('FIT synthétique binaire lu par le véritable parseur',()=>inspect(packed(fixture()),plan).phases.length===3);
 test('Endurance 3 phases conformes',()=>pilotScore(evaluate(fixture()),plan).score===10);
 test('Phases fixes 60/60/60 secondes',()=>evaluate(fixture()).phases.every(p=>p.seconds===60));
 test('FC moyenne de travail correcte',()=>evaluate(fixture()).phases[1].hrMean===130);
 test('Pause localisée par événements non comptée',()=>{const t=timeline(fixture({pause:30,events:true}));return t.seconds===180&&t.elapsed===210&&t.measured===180;});
 test('Pause sans événements refusée',()=>refuses(()=>timeline(fixture({pause:30}))));
 test('Pas de fermeture timer refusé',()=>refuses(()=>timeline(fixture({events:true}).filter(m=>m.global!==21||m.fields[1]!==4))));
 test('Chronomètre incohérent refusé',()=>{const m=fixture({events:true});m.at(-1).fields[8]=170000;return refuses(()=>timeline(m));});
 test('Relevés inversés refusés',()=>{const m=fixture();[m[5],m[6]]=[m[6],m[5]];return refuses(()=>timeline(m));});
 test('Trou supérieur à 5 s non imputé',()=>evaluate(fixture({missing:i=>i>70&&i<90})).phases[1].hrValid===40);
 test('Couverture insuffisante dans une phase : sans note',()=>pilotScore(evaluate(fixture({missing:i=>i>70&&i<90})),plan).score===null);
 test('FC invalide exclue',()=>evaluate(fixture({hr:i=>i===70?255:130})).phases[1].hrValid===59);
 test('Cadence zéro non imputée',()=>evaluate(fixture({cad:0})).phases.every(p=>p.cadValid===0));
 test('Dépassement conservé dans le retour au calme',()=>evaluate(fixture({seconds:210})).phases[2].seconds===90);
 test('Séance trop courte : phase absente, sans note',()=>pilotScore(evaluate(fixture({seconds:120})),plan).score===null);
 test('Pas de prescription : seulement séance entière',()=>extract(timeline(fixture())).length===1&&pilotScore(evaluate(fixture(),null),null).score===null);
 test('Cadence sans repérage des blocs : note indisponible',()=>pilotScore(evaluate(fixture()),{...plan,type:'cadence'}).score===null);
 test('Objectif repos hors barème',()=>pilotScore(evaluate(fixture()),{...plan,type:'repos'}).score===null);
 test('Phase sans cible refusée',()=>refuses(()=>evaluate(fixture(),{A:{...plan.A,blocks:[{name:'invalide',minutes:3,hr:null}]}})));
 test('Franchissement de frontière réparti sans double comptage',()=>{const t=timeline(fixture({missing:i=>i===60}));const p=extract(t,plan);return p.reduce((s,x)=>s+x.hrValid,0)===180&&p[0].above===1&&p[1].inRange===60;});

 function coros(delta=4.09){const times=[[0,29],[51,355],[401,3978],[3983,4984],[5030,5094]];const m=[];for(const [a,b] of times)for(let i=a;i<=b;i++)m.push({global:20,fields:{253:start+i,3:130,4:90}});for(const [a,b] of times){m.push({global:21,fields:{253:start+a,0:0,1:0}},{global:21,fields:{253:start+b,0:0,1:4}});}m.push({global:18,fields:{2:start,7:5094110,8:Math.round((4975+delta)*1000)}});return m;}
 test('Profil temporel COROS reproduit : cinq périodes et écart 4,09 s',()=>{const t=timeline(coros());return t.activeSpans===5&&t.measured===4975&&Math.abs(t.gap+4.09)<1e-8&&t.diagnosticOnly;});
 test('Temps manquant jamais imputé à un capteur',()=>{const t=timeline(coros()),p=extract(t)[0];return Math.abs(p.seconds-4979.09)<1e-8&&p.hrValid===4975&&p.cadValid===4975&&p.hrCoverage<1;});
 test('Écart positif faible : diagnostic seulement',()=>{const t=timeline(coros(-4.09));return t.measured===4975&&t.diagnosticOnly&&t.duration===4975;});
 test('Écart supérieur à la marge des cinq périodes refusé',()=>refuses(()=>timeline(coros(5.1))));
 test('Écart négatif supérieur à la marge refusé',()=>refuses(()=>timeline(coros(-5.1))));
 test('Notation toujours suspendue au-delà de 1 s même si phases conformes',()=>pilotScore({...evaluate(fixture()),diagnosticOnly:true,reconstructed:176},plan).score===null);
 test('Aucune note rétroactive même si diagnostic accepté',()=>{const r=inspect(packed(coros()),null);return r.phases.length===1&&pilotScore(r,null).score===null;});
 return {version:'H6-G3D2.1',tests:details.length,reussis:details.filter(x=>x.ok).length,echecs:details.filter(x=>!x.ok).length,details,ecrituresFIT:0,ecrituresSuivi:0};}
