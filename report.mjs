import {compareSession} from './adherence.mjs';
import {weatherCompare} from './weather.mjs';
import {evaluate,independentHistory} from './evaluation.mjs';
import {match} from './route.mjs';
const f=Number.isFinite;
export function report(r,history=[],weatherFor=null,session=null){
 const e=evaluate(r,history),s=r.summary??{}, bands=(r.bands??[]).filter(b=>b.seconds>=120&&f(b.vamHr)&&b.vamHr>0);
 const previous=independentHistory(history).filter(x=>Date.parse(x.date)<Date.parse(r.date));
 const peers=previous.filter(x=>match(r.route,x.route)&&f(x.summary?.hr)&&f(s.hr)&&Math.abs(x.summary.hr-s.hr)<=5);
 const referencePeers=weatherFor?peers.filter(x=>weatherCompare(weatherFor(r),weatherFor(x))==='Météo déclarée similaire'):[];
 const values=referencePeers.map(x=>evaluate(x).efficiency).filter(x=>f(x)&&x>0).sort((a,b)=>a-b);
 const median=values.length?(values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2:null;
 const coefficient=values.length>=3&&f(e.efficiency)&&e.efficiency>0?100*e.efficiency/median:null;
 const ranks=['km','gain','seconds'].map(key=>{const v=[r,...previous].map(x=>x.summary?.[key]).filter(f);return {key,rank:f(s[key])?1+v.filter(x=>x>s[key]).length:null,count:v.length}});
 const trend=[...peers,r].sort((a,b)=>Date.parse(a.date)-Date.parse(b.date)).map(x=>({date:x.date,speed:x.summary?.speed,efficiency:evaluate(x).efficiency}));
 return { ...e,coefficient,referenceCount:values.length,ranks,trend,globalScore:sessionScore(session,r),sportScore:sportScore(r,session,e),confidence:r.cardiac?.coverage>=.8&&r.quality?.accepted>=300?'partielle : mesures disponibles, pente estimée':'faible : couverture limitée',orientation:e.improvements.length?'Travailler la souplesse de pédalage sur les pentes signalées, en respectant la récupération.':'Consolider la régularité ; laisser le coach déterminer la charge selon la récupération.',bands};
}

// Provisional prescription adherence, not physiological performance.
export function sessionScore(session,r){
 if(!session||Date.parse(session.created)>Date.parse(r.date)||!Number.isFinite(session.minutes)||session.minutes<=0||!Number.isFinite(r.summary?.seconds)||r.summary.seconds<=0)return null;
 const rows=compareSession(session,r).slice(0,3);
 if(rows.some(x=>x.status==='Non évaluable'))return null;
 const weights=[5,3,2];
 return rows.reduce((sum,x,i)=>sum+(x.status==='Dans la plage'?weights[i]:0),0);
}

// Objective-dependent descriptive score, never a fitness estimate.
export function sportScore(r,session,e=evaluate(r)){
 const plan=sessionScore(session,r);
 if(plan===null||!session||session.type!=="cadence"||!Number.isFinite(e.score)||!session.cadenceTargets||!r.bands?.every((b,i)=>JSON.stringify(b.target)===JSON.stringify(session.cadenceTargets[i])))return null;
 return (plan+e.score)/2;
}
