// H6-G3D3 — descriptive comments and guarded pilot scoring, no storage.
import * as V from './h6g3a-tracking.mjs';
import {eligible} from './h6d2-tracking.mjs';
import {inspect,pilotScore} from './h6g3d21-phases.mjs';
const f=Number.isFinite, fmt=(x,d=1)=>x.toLocaleString('fr-FR',{maximumFractionDigits:d});
const signed=x=>(x>0?'+':'')+fmt(x)+' %';
const diff=(a,b)=>f(a)&&f(b)&&b>0?(a/b-1)*100:null;
const adequate=(b,k)=>f(b?.seconds)&&b.seconds>=120&&f(b[k])&&b[k]>=80&&b[k]<=100;
export function comments(s,a,previous){
 const positive=[],improve=[],context=[],comparisons=[];
 const x=s.summary??{},bands=a.performance??[],ok=bands.filter(b=>b.adherenceOK),meanOK=ok.filter(b=>Array.isArray(b.target)&&f(b.cadence)&&b.cadence>=b.target[1]&&b.cadence<=b.target[2]);
 if(ok.length){(meanOK.length?positive:improve).push(`${meanOK.length}/${ok.length} pentes suffisamment documentées ont une cadence moyenne dans la cible enregistrée.`);if(f(a.adherence)){context.push(`Respect temporel pondéré : ${fmt(a.adherence)} %. Une moyenne dans la cible ne signifie pas que toute la pente a été pédalée dans la cible.`);const lowest=[...ok].sort((b,c)=>b.adherence-c.adherence)[0];if(lowest.adherence<70)improve.push(`Priorité d’observation : ${lowest.label}, ${fmt(lowest.adherence)} % du temps dans la cible historique. Vérifier la régularité, sans forcer le braquet ni la FC.`);}}
 if(f(s.cardiac?.coverage)&&s.cardiac.coverage>=.8&&s.cardiac.coverage<=1.001&&f(x.hr))positive.push(`FC moyenne ${fmt(x.hr)} bpm avec ${fmt(Math.min(1,s.cardiac.coverage)*100,2)} % de couverture.`);
 if(a.cardiac&&f(s.cardiac?.validSeconds)&&s.cardiac.validSeconds>0){const z=a.cardiac,high=z.slice(2).reduce((n,b)=>n+b.seconds,0)/s.cardiac.validSeconds*100;if(f(high)&&high>=0&&high<=100.1)context.push(`${fmt(high)} % du temps cardiaque valide en zones 3 à 6 enregistrées. À interpréter selon l’objectif et les phases, pas comme un échec automatique.`);}
 if(s.type==='road'&&previous?.type==='road')for(const b of bands){const p=(previous.bands??[]).find(v=>v.label===b.label);if(!adequate(b,'hrCoverage')||!adequate(p,'hrCoverage')||!f(b.ratio)||!f(p.vamHr)||b.ratio<=0||p.vamHr<=0||!f(b.vam)||!f(p.vam)||b.vam<=0||p.vam<=0)continue;const dv=diff(b.vam,p.vam),dr=diff(b.ratio,p.vamHr);comparisons.push(`${b.label} : VAM ${signed(dv)}, ratio VAM/FC ${signed(dr)} par rapport à la précédente sortie route (${new Date(previous.date).toLocaleDateString('fr-FR')}). Écarts bruts, conditions non contrôlées.`);}
 if(f(a.current)&&f(a.prev)&&a.prev>0)context.push(`CEG ${fmt(a.current,2)} : ${signed(diff(a.current,a.prev))} face à la précédente sortie éligible. Cet indice favorise mécaniquement la cadence ; il ne mesure pas le rendement physiologique.`);
 if(s.type==='indoor'){context.push('Home trainer : les pentes route, la VAM et le CEG route ne sont pas applicables.');if(f(x.cadence)&&x.cadence>0)positive.push(`Cadence moyenne ${fmt(x.cadence)} tr/min. La régularité ne peut pas être déduite de cette moyenne.`);}
 return {positive,improve,context,comparisons};
}
export function evaluate({row,track,paired=false,now=new Date()}){
 const no=reason=>({note:{score:null,reason},extraction:null,annotation:null});
 if(!row||paired)return no('Séance consolidée ou FIT indisponible.');
 try{
 const t=track===null?null:V.validate(track),id=row.id,report=row.report;
 const items=t?.items??[],item=items.find(x=>x.rideId===id&&!x.cancelled),p=item?V.effective(item):null;
 const annotation=items.find(x=>x.day===new Date(report.date).toLocaleDateString('sv-SE')&&x.annotation)?.annotation??null;
 const applicable=!!(p&&eligible(p,[{id,report}],now).length);
 const plan=applicable?p.plan:null;
 if(!(row.buffer instanceof ArrayBuffer))return {...no('Données binaires FIT indisponibles.'),annotation};
 const extraction=inspect(row.buffer,plan);
 if(!f(report.summary?.seconds)||Math.abs(extraction.seconds-report.summary.seconds)>1||Date.parse(extraction.start)!==Date.parse(report.date))return {...no('Le résumé et le FIT ne concordent pas.'),annotation};
 let note=pilotScore(extraction,plan);
 if(plan?.type==='cadence')note={score:null,reason:'Blocs de travail cadence non repérés : aucune note globale.'};
 return {note,extraction,annotation,planType:plan?.type??null};
 }catch(e){return no('Évaluation indisponible : '+e.message);}
}
