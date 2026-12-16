// R14N — automatic choice of a candidate theme, NOT a workout prescription.
// No new cadence, HR, duration or power targets. No claims of a detected deficit.
const ck=(x,m)=>{if(!x)throw Error(m)};
const monthIndex=m=>{ck(typeof m==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m),'invalid-month');return Number(m.slice(0,4))*12+Number(m.slice(5,7))-1};
const themes=[
 ['effort-recovery','cardiovascular','Efforts et récupérations',['general','endurance']],
 ['easy-endurance','endurance','Endurance fondamentale',['endurance','long-distance','general']],
 ['progressive-cadence','coordination','Cadence progressive',['cadence','general']],
 ['pedaling-fluidity','coordination','Fluidité et vélocité',['cadence','general']],
 ['force-endurance','muscular','Force-endurance',['climbing','general']],
 ['sustained-effort','cardiovascular','Effort prolongé',['climbing','endurance']],
 ['climbing-endurance','climbing','Endurance en montée',['climbing','long-distance']],
 ['gear-management','coordination','Gestion des braquets',['cadence','climbing']],
 ['effort-economy','pacing','Gestion et régularité de l’effort',['endurance','long-distance','general']],
 ['late-session-consistency','endurance','Régularité en fin de séance',['long-distance','endurance']],
 ['progressive-effort','pacing','Effort progressif',['general','climbing']],
 ['active-recovery','recovery','Récupération active',['general','long-distance']]
];
const catalog=Object.freeze(themes.map(([id,family,title,goals])=>Object.freeze({id,family,title,goals:Object.freeze(goals)})));
export function themeCatalog(){return catalog.map(x=>({...x,goals:[...x.goals]}))}
const goalSet=['general','endurance','long-distance','cadence','climbing'];
// History must be matched to completed guided appointments. It cannot be used to
// infer a physiological need without separate qualified evidence.
export function chooseGuidedTheme({mode,preview,month,goal,history=[],referenceReview=null}={}){
 ck(mode==='simulation'&&goalSet.includes(goal),'simulation-context-required');
 const at=monthIndex(month),s=preview?.summary;
 ck(s?.schema==='R14M-reservation-preview-v1'&&s.simulation===true&&s.exerciseClearance===false&&s.activePrescription===false&&Array.isArray(preview.rows)&&preview.ledger?.schema==='R14A-appointments-v1','invalid-preview');
 ck(Array.isArray(history)&&history.length<=1200,'invalid-history');
 const known=new Map(catalog.map(x=>[x.id,x])),seen=new Set();
 const completed=new Map(preview.ledger.months.filter(r=>r.kind==='guided'&&r.state==='completed').map(r=>[r.month,r]));
 for(const h of history){ck(h&&monthIndex(h.month)<at&&!seen.has(h.month)&&known.has(h.themeId)&&completed.has(h.month),'unqualified-history');seen.add(h.month)}
 const missing=Array.from(completed.keys()).filter(m=>monthIndex(m)<at&&!seen.has(m)).length;
 const base={schema:'R14N-theme-preview-v1',theme:null,reason:null,origin:'coach',catalogSize:catalog.length,historyMissing:missing,simulation:true,requiresDayReview:true,activePrescription:false,exerciseClearance:false,protocol:null,physiologicalNeedInferred:false,persisted:false};
 const row=preview.rows.find(r=>r.date?.slice(0,7)===month&&r.appointment?.kind==='guided'&&r.appointment.origin==='coach');
 const entry=preview.ledger.months.find(r=>r.month===month);
 if(!row||entry?.kind!=='guided'||entry.state!=='planned'||entry.date!==row.date||s.appointment!=='guided'||s.caution!=='no-reported-alert')return {...base,reason:s.appointment==='ftp-review'?'ftp-priority':'no-qualified-guided-appointment'};
 if(missing)return {...base,reason:'theme-history-incomplete'};
 const sorted=[...history].sort((a,b)=>monthIndex(a.month)-monthIndex(b.month)),last=sorted.at(-1),lastFamily=last?known.get(last.themeId).family:null;
 // An explicit benchmark review must identify a completed prior theme and be
 // attached to the same calendar month. Six months is an engineering rotation,
 // not a physiological prescription or a guarantee of comparable conditions.
 if(referenceReview!==null){
  ck(referenceReview?.source==='simulation-fixture'&&referenceReview.reviewMonth===month&&referenceReview.reason==='comparability-review'&&known.has(referenceReview.themeId)&&sorted.some(h=>h.themeId===referenceReview.themeId&&h.month===referenceReview.previousMonth),'unqualified-reference-review');
  const latest=sorted.filter(h=>h.themeId===referenceReview.themeId).at(-1);
  if(latest.month===referenceReview.previousMonth&&at-monthIndex(latest.month)>=6)return {...base,theme:{...known.get(latest.themeId)},reason:'repeat-reference-for-comparison'};
 }
 const pool=catalog.filter(t=>t.family!==lastFamily);
 const ranked=pool.map(t=>{const uses=sorted.filter(h=>h.themeId===t.id),recent=uses.at(-1),familyUses=sorted.filter(h=>known.get(h.themeId).family===t.family&&at-monthIndex(h.month)<=6).length;return {t,goal:t.goals.includes(goal)?1:0,recency:recent?at-monthIndex(recent.month):9999,familyUses}}).sort((a,b)=>b.goal-a.goal||a.familyUses-b.familyUses||b.recency-a.recency||a.t.id.localeCompare(b.t.id));
 return {...base,theme:{...ranked[0].t},reason:'goal-and-diversity-not-measured-deficit'};
}
