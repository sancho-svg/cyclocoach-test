import {buildContext,sourceIdentity,matchesSource,publicSummary} from './context.mjs';
const modes=['strict','provisional-interior','conditional-candidate','declared-only'],kinds=['road','indoor','virtual'];
const id=['a','b','c'].map(x=>x.repeat(64)),bundle={schema:'R8F-isolated-archive-v1',jsonHash:id[0],zipHash:id[1],indexHash:id[2]};
const matrix=f=>Object.fromEntries(kinds.map(k=>[k,Object.fromEntries(modes.map(m=>[m,f(k,m)]))]));
const mm=f=>Object.fromEntries(modes.map(m=>[m,f(m)]));
function fixture(){
 const totals=matrix((k,m)=>{const a=k==='road'&&m==='provisional-interior';return {files:a?1:0,declaredTimerMs:a?100000:0,heartSeconds:a?80:0};});
 const coverage=matrix((k,m)=>{const a=k==='road'&&m==='provisional-interior';return {files:a?1:0,qualifiedSeconds:a?75:0,excludedOutsideReferenceSeconds:a?5:0,coveragePercent:a?75:null};});
 return {schema:'R8O-history-drift-v1',archivesVerified:2,indexVerified:true,allFitIntegrityVerified:true,primaryCountedOnce:true,readOnly:true,activeApplicationModified:false,learningEligible:false,gridChangeAuthorized:false,read:{primary:1},loadSport:{lastDay:'2026-12-13'},loadHistory:{schema:'R8M-heart-exposure-v1',activities:1,anchor:'latest-activity-start-day',dayBasis:'activity-start-UTC',historicalThresholdsKnown:false,totals,windows:Object.fromEntries([7,28,42].map(n=>[n,JSON.parse(JSON.stringify(totals))]))},indexHistory:{schema:'R8N-reserve-integral-v1',coverage:Object.fromEntries(['all',7,28,42].map(n=>[n,JSON.parse(JSON.stringify(coverage))]))},cadenceHistory:{coarse:mm(()=>({displayable:0})),fine:mm(()=>({displayable:0}))},pairHistory:{coarse:mm(()=>({displayable:0,candidates:0})),fine:mm(()=>({displayable:0,candidates:0}))},driftHistory:{schema:'R8O-indoor-drift-v1',modes:mm(()=>({files:0,filesWithComparable:0}))},powerHistory:{schema:'R8L-indoor-power-v1',modes:mm(()=>({files:0,byDuration:{3600:0}}))}};
}
export function runTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=f=>{try{f();return false}catch{return true}},make=(r=fixture(),d='2026-12-15')=>buildContext(r,id,d);
 check('Source exacte et changement de source détecté',()=>matchesSource(make(),bundle)&&!matchesSource(make(),{...bundle,zipHash:'d'.repeat(64)})&&sourceIdentity(bundle)[0]===id[0]);
 check('Fenêtres ancrées à la dernière activité, pas à aujourd’hui',()=>make().ageDays===2&&!make().currentDayAligned&&make(fixture(),'2026-12-13').currentDayAligned);
 check('Date future ou invalide refusée',()=>reject(()=>make(fixture(),'2026-12-12'))&&reject(()=>make(fixture(),'2026-02-30')));
 check('Rapport partiel ou intégrité non validée refusés',()=>reject(()=>make({...fixture(),allFitIntegrityVerified:false}))&&reject(()=>make({...fixture(),schema:'R8N-history-index-v1'})));
 check('Couverture exacte et absence distincte de zéro',()=>make().periods.all.road['provisional-interior'].coveragePercent===75&&make().periods.all.road.strict.coveragePercent===null);
 check('Couverture artificielle refusée',()=>{let r=fixture();r.indexHistory.coverage.all.road['provisional-interior'].coveragePercent=99;return reject(()=>make(r));});
 check('Durée hors référence non extrapolée',()=>{let x=make().periods.all.road['provisional-interior'];return x.qualifiedSeconds===75&&x.heartSeconds===80;});
 check('Inventaire non dédoublonné refusé',()=>{let r=fixture();r.read.primary=2;return reject(()=>make(r));});
 check('Fenêtres non emboîtées refusées',()=>{let r=fixture(),a=r.loadHistory.windows[7].road['provisional-interior'],c=r.indexHistory.coverage[7].road['provisional-interior'];a.files=2;c.files=2;return reject(()=>make(r));});
 check('Modes séparés et aucune prescription',()=>make().periods.all.road.strict.files===0&&make().periods.all.road['provisional-interior'].files===1&&Object.values(make().permissions).every(x=>x===false));
 check('Aucune donnée de puissance ou de FC individuelle dans le diagnostic',()=>{let s=publicSummary(make());return !('source'in s)&&!('periods'in s)&&!('anchor'in s)&&s.activities===1;});
 check('Données sportives non autorisées ne débloquent rien',()=>{let r=fixture();r.gridChangeAuthorized=true;return reject(()=>make(r));});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
