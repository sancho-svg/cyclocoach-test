// R11G: source-linked documentary context, never a new right to prescribe.
import {cadenceBrief} from '../banc-r11f-referentiel/cadence.mjs';
import {explainPreview} from '../banc-central/science-r10v.mjs';
import {CATALOG} from '../banc-r10b-library/library.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)};
const sources=[
 ['36640771','Galán-Rioja et al.',2023,'systematic-review','Sept études chez des cyclistes entraînés.','Aucun modèle de périodisation favorisé par les preuves disponibles sur 8 à 12 semaines.','Peu d’études à l’échelle de la saison ; ne définit pas la durée ou le volume personnel.'],
 ['39788807','Cove et al.',2025,'systematic-review-meta-analysis','41 études, 797 participants ; cyclistes entraînés, VO2max au moins 59 ml/kg/min.','Les modèles polarisés et non polarisés ont donné des améliorations comparables dans les analyses.','Population sélectionnée ; absence de différence significative ne démontre pas l’équivalence universelle. Ne définit pas de dosage individuel.'],
 ['26423706','Saw et al.',2016,'systematic-review','56 études originales dans différentes populations sportives.','Les mesures subjectives reflétaient les variations de charge avec davantage de sensibilité et de constance que les mesures objectives étudiées.','Les mesures ne sont pas interchangeables ; ne valide ni le journal CycloCoach ni un seuil individuel de récupération.'],
 ['28463642','Bourdon et al.',2017,'consensus','Consensus sur le suivi des charges sportives.','Cadre de suivi des charges internes et externes, interprétées dans leur contexte.','Consensus, pas essai d’efficacité de nos règles ni validation d’une charge calculée uniquement par FC.'],
 ['32502973','Impellizzeri et al.',2020,'methodological-critique','Analyse conceptuelle du ratio charge aiguë/chronique.','Les problèmes liés aux ratios et aux hypothèses causales limitent leur usage comme indicateurs pronostiques causaux.','Ne permet pas de définir une zone de sécurité ou de risque individuel.'],
 ['26902667','Étude de terrain sur la cadence individuelle',2016,'field-method','Méthode fondée sur la puissance, la FC et la cadence, recueillies sur une période prolongée.','Les auteurs proposent une modélisation de l’optimum de cadence à partir de ces mesures.','Une VAM ou une vitesse ne remplace pas la puissance mesurée ; méthode non transposable directement aux données routières sans puissance.']
].map(([pmid,authors,year,design,population,finding,limit])=>({pmid,authors,year,design,population,finding,limit,url:'https://pubmed.ncbi.nlm.nih.gov/'+pmid+'/',access:'abstract-or-bibliographic-summary'}));
const permitted=['rest','recovery','endurance','cadence'];
const mapping={rest:['26423706','28463642','32502973'],recovery:['26423706','28463642','32502973'],endurance:['36640771','39788807','28463642','32502973'],cadence:['26902667','28463642','32502973']};
const reserved={
 long:['Durabilité sur sorties comparables','Nutrition, récupération et durée tolérée à documenter'],
 progressive:['Progression d’effort','Référence d’intensité et tolérance à vérifier'],
 climb:['VAM, vitesse et FC en montée','Pente, vent, terrain, fatigue et cadence comparables'],
 rolling:['Régularité sur relief variable','Transitions et sécurité routière à documenter'],
 tempo:['Effort soutenu maîtrisé','Intensité et volume individuels non calibrés'],
 threshold:['Tolérance à l’effort au seuil','Référence de seuil actuelle à vérifier'],
 aerobic:['Capacité aérobie','Absence de VO2max mesurée et de dosage personnel'],
 muscular:['Tolérance musculaire','Couple non mesuré, douleur et technique à examiner'],
 variation:['Variations d’allure contrôlées','Intensité et récupération non calibrées'],
 repeat:['Répétabilité des efforts','Durée, intensité et récupération non calibrées'],
 regularity:['Effort régulier comparable','Effets du terrain, vent et matériel à séparer'],
 nutrition:['Tolérance du ravitaillement','Apports, besoins et conditions à documenter'],
 event:['Préparation spécifique de l’épreuve','Profil, calendrier et tolérance à la durée à vérifier'],
 free:['Plaisir et sécurité','Pas de défi ni de prescription de performance']
};
const rules={
 rest:{objective:'Ne pas ajouter de charge cycliste quand la situation est défavorable.',measure:'Évolution du ressenti et des symptômes ; ne pas assimiler absence de vélo à récupération.',intensity:'Aucune séance imposée.'},
 recovery:{objective:'Observer la tolérance d’un roulage très facile.',measure:'Confort pendant et après, sans aggravation ; comparer au repos sans prétendre à une supériorité.',intensity:'Très facile uniquement, aperçu conditionnel.'},
 endurance:{objective:'Soutenir un effort aérobie facile.',measure:'Conversation possible, confort et régularité à contexte comparable.',intensity:'Facile ; aucune cible individuelle chiffrée établie.'},
 cadence:{objective:'Coordination du pédalage sans braquet forcé.',measure:'Cadence, confort, VAM/vitesse et FC contextualisés ; associations descriptives uniquement.',intensity:'Facile ; grille actuelle inchangée.'}
};
export function documentaryCatalog(){
 const brief=cadenceBrief(),allSources=[...sources.map(r=>({...r})),...brief.notes.map(r=>({pmid:r.pmid,authors:r.authors,year:r.year,design:r.design,population:r.sample,finding:r.finding,limit:r.limitations,url:r.source,access:r.access}))];
 const ids=new Set(allSources.map(r=>r.pmid));
 ck(ids.size===allSources.length&&allSources.every(r=>r.finding&&r.limit&&r.access),'Sources incohérentes');
 const sheets=CATALOG.map(f=>{
  if(!permitted.includes(f.id)){ck(!f.selectable&&reserved[f.id],'Famille non documentée');return {id:f.id,title:f.title,status:'research-required',objective:reserved[f.id][0],missing:reserved[f.id][1],sources:[],minutes:null,activePrescription:false}}
  ck(f.selectable,'Famille interdite');
  const refs=[...mapping[f.id],...(f.id==='cadence'?brief.notes.map(r=>r.pmid):[])];
  ck(refs.every(id=>ids.has(id)),'Source manquante');
  return {id:f.id,title:f.title,status:'documentary-preview',...rules[f.id],sources:refs,minutes:null,activePrescription:false};
 });
 ck(sheets.length===18&&sheets.filter(s=>s.status==='documentary-preview').length===4,'Catalogue incohérent');
 return {schema:'R11G-documentary-catalog-v1',reviewedOn:'2026-12-15',sheets,sources:allSources,scientificReviewCompleted:false,riskOfBiasRated:false,individualCalibration:false,activePrescription:false};
}
export function attachDocumentaryContext(p){
 const base=explainPreview(p),cat=documentaryCatalog(),sheet=cat.sheets.find(x=>x.id===p.candidate);
 // Original decision preserved exactly. No raw retrieved titles, notes or external data accepted as inputs.
 const ids=sheet?.sources??mapping.rest,refs=cat.sources.filter(s=>ids.includes(s.pmid));
 return {schema:'R11G-preview-context-v1',candidate:base.candidate,objective:base.objective,measure:base.measure,limit:base.limit,documentaryNotes:refs.map(r=>({...r})),intensity:sheet?.intensity??'Aucune séance validée.',sourceStatus:'documentary-not-systematic-review',decisionChanged:false,minutes:null,activePrescription:false,changeGrid:false};
}
export function runDocumentaryTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const p=candidate=>({candidate,activePrescription:false,provisional:true,minutes:null,fitnessEstimated:false,fatigueEstimated:false,recoveryEstimated:false});
 check('R11G : 18 familles recensées, quatre documentées et quatorze réservées',()=>{let x=documentaryCatalog();return x.sheets.length===18&&x.sheets.filter(s=>s.status==='research-required').length===14&&x.sources.length===9});
 check('R11G : aucune famille réservée ne reçoit de source prétendument spécifique',()=>documentaryCatalog().sheets.filter(x=>x.status==='research-required').every(x=>x.sources.length===0&&x.missing&&x.minutes===null&&!x.activePrescription));
 check('R11G : neuf sources distinctes et limites explicites',()=>{let x=documentaryCatalog();return new Set(x.sources.map(r=>r.pmid)).size===9&&x.sources.every(r=>r.limit&&r.access)});
 check('R11G : endurance, modèles concurrents documentés',()=>attachDocumentaryContext(p('endurance')).documentaryNotes.some(r=>r.pmid==='39788807'));
 check('R11G : cadence sans assimilation de la VAM à la puissance',()=>attachDocumentaryContext(p('cadence')).documentaryNotes.some(r=>r.pmid==='26902667'&&r.limit.includes('ne remplace pas')));
 check('R11G : récupération sans mesure physiologique inventée',()=>attachDocumentaryContext(p('recovery')).documentaryNotes.some(r=>r.pmid==='26423706'));
 check('R11G : décision de sécurité jamais modifiée',()=>['stop','rest','unavailable','review'].every(k=>{let x=attachDocumentaryContext(p(k));return x.candidate===k&&!x.decisionChanged&&!x.activePrescription}));
 check('R11G : familles réservées non activables',()=>['threshold','tempo','long','climb'].every(k=>reject(()=>attachDocumentaryContext(p(k)))));
 check('R11G : décision active falsifiée refusée',()=>reject(()=>attachDocumentaryContext({...p('cadence'),activePrescription:true})));
 check('R11G : durée proposée falsifiée refusée',()=>reject(()=>attachDocumentaryContext({...p('endurance'),minutes:90})));
 check('R11G : aucune modification des entrées ou du catalogue',()=>{let x=p('cadence'),a=JSON.stringify(x),b=documentaryCatalog();b.sources[0].finding='fixture';attachDocumentaryContext(x);return JSON.stringify(x)===a&&documentaryCatalog().sources[0].finding!=='fixture'});
 check('R11G : toute note reste non prescriptive et non calibrée',()=>{let x=documentaryCatalog();return !x.scientificReviewCompleted&&!x.individualCalibration&&!x.riskOfBiasRated&&x.sheets.every(s=>!s.activePrescription&&s.minutes===null)});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
