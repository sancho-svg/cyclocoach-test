// Indices descriptifs, jamais une prescription. Fenêtres fixes de trois séances, sans sélection a posteriori.
export const WINDOW=3, MIN_SECONDS=30, CHANGE=2;
const round=x=>Math.round(x*100)/100, avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
const key=g=>JSON.stringify([g.gradeBand,g.heartBand,g.cadenceBand]);
const metric=g=>g.gradeBand>0?g.estimatedVAM:g.meanSpeed;
const delta=(a,b)=>a>0?round(100*(b-a)/a):null;
const direction=d=>d===null?'indéterminée':d>CHANGE?'hausse descriptive':d< -CHANGE?'baisse descriptive':'écart limité';
const sign=d=>d>CHANGE?1:d< -CHANGE?-1:0;
export function learning(sessions){
 if(!Array.isArray(sessions)||sessions.length>3000)throw Error('Historique apprentissage invalide');
 const ids=new Set();for(const s of sessions){if(typeof s.id!=='string'||!s.id||ids.has(s.id)||!Number.isSafeInteger(s.createdAt)||s.createdAt<0)throw Error('Identifiant ou date invalide');ids.add(s.id)}
 const ordered=[...sessions].sort((a,b)=>a.createdAt-b.createdAt||a.id.localeCompare(b.id));
 const old=ordered.length>=2*WINDOW?ordered.slice(-2*WINDOW,-WINDOW):[],recent=ordered.slice(-WINDOW);
 const validWindows=old.length===WINDOW&&recent.length===WINDOW&&old.at(-1).createdAt<recent[0].createdAt;
 const keys=new Set(),maps=ordered.map(s=>{const m=new Map();for(const g of s.performance.groups){const k=key(g);if(m.has(k))throw Error('Groupe dupliqué');if(!Number.isSafeInteger(g.seconds)||g.seconds<=0||!Number.isFinite(g.gradeBand)||g.gradeBand<0||!Number.isFinite(g.heartBand)||!Number.isFinite(g.cadenceBand)||!Number.isFinite(metric(g))||metric(g)<=0||!Number.isFinite(g.meanSpeed)||g.meanSpeed<=0||!Number.isFinite(g.meanHeart)||g.meanHeart<=0||!Number.isFinite(g.speedPerHeart)||g.gradeBand>0&&!Number.isFinite(g.vamPerHeart))throw Error('Groupe invalide');m.set(k,g);keys.add(k)}return m});
 if(keys.size>2000||keys.size*ordered.length>100000)throw Error('Plafond des courbes de ce banc');
 const startOld=ordered.length-2*WINDOW,startRecent=ordered.length-WINDOW;
 const rows=[...keys].sort().map(k=>{const [gradeBand,heartBand,cadenceBand]=JSON.parse(k);const points=ordered.map((s,i)=>{const g=maps[i].get(k),valid=!!g&&g.seconds>=MIN_SECONDS;return {session:i+1,createdAt:s.createdAt,seconds:g?.seconds??0,value:valid?metric(g):null,speed:valid?g.meanSpeed:null,heart:valid?g.meanHeart:null,ratio:valid?(gradeBand>0?g.vamPerHeart:g.speedPerHeart):null}});
 const a=validWindows?points.slice(startOld,startRecent):[],b=validWindows?points.slice(startRecent):[];const count=p=>p.filter(x=>x.value!==null).length,eligible=validWindows&&count(a)===WINDOW&&count(b)===WINDOW;
 const oldMean=eligible?round(avg(a.map(p=>p.value))):null,recentMean=eligible?round(avg(b.map(p=>p.value))):null;
 const change=eligible?delta(avg(a.map(p=>p.value)),avg(b.map(p=>p.value))):null;
 return {gradeBand,heartBand,cadenceBand,metric:gradeBand>0?'VAM estimée (m/h)':'Vitesse (km/h)',points,oldValid:count(a),recentValid:count(b),eligible,oldMean,recentMean,deltaPercent:change,trend:eligible?direction(change):'données insuffisantes',confidence:eligible?'comparaison descriptive de deux fenêtres complètes':'insuffisante'};
 });
 // Appariement de deux cadences dans chacune des six mêmes séances ; pas de comparaison entre FC/pentes différentes.
 const pairs=[];const strata=new Map();for(const r of rows){const k=JSON.stringify([r.gradeBand,r.heartBand]);if(!strata.has(k))strata.set(k,[]);strata.get(k).push(r)}
 for(const list of strata.values()){list.sort((a,b)=>a.cadenceBand-b.cadenceBand);for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){const a=list[i],b=list[j];const p=validWindows?a.points.slice(-6).map((q,k)=>{const v=b.points[b.points.length-6+k].value;return q.value===null||v===null?null:delta(q.value,v)}):[];const n=p.filter(x=>x!==null).length;const directions=p.filter(x=>x!==null).map(sign);const concordant=n===6&&(directions.every(x=>x===1)||directions.every(x=>x===-1));const favored=concordant?(directions[0]===1?b.cadenceBand:a.cadenceBand):null;
 pairs.push({gradeBand:a.gradeBand,heartBand:a.heartBand,cadenceA:a.cadenceBand,cadenceB:b.cadenceBand,pairedOld:validWindows?p.slice(0,3).filter(x=>x!==null).length:0,pairedRecent:validWindows?p.slice(3).filter(x=>x!==null).length:0,pairedSessions:n,deltaPercent: n===6?round(avg(p)):null,minDelta:n===6?Math.min(...p):null,maxDelta:n===6?Math.max(...p):null,confidence:n<6?'insuffisante':concordant?'concordance descriptive répétée':'résultats mixtes ou écarts limités',candidateBand:favored,action:concordant?'Plage à tester de nouveau, sans changement de cible.':'Conserver la grille ; compléter ou répéter les observations.'});}}
 return {mode:'simulation',sessions:ordered.length,windowSize:WINDOW,windowsComparable:validWindows,oldSessions:old.map(s=>s.createdAt),recentSessions:recent.map(s=>s.createdAt),rows,pairs,gridChangeAllowed:false,method:'Six dernières séances, deux fenêtres disjointes de trois, poids égal par séance. FC et pente proches ; vent, fatigue, puissance et parcours non contrôlés. Aucun niveau de confiance probabiliste.'};
}
