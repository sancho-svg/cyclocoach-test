// R11F — curated source notes, separate from automatically discovered metadata.
const RECORDS=[
  {
    "pmid": "28095074",
    "year": 2017,
    "authors": "Hansen et Rønnestad",
    "source": "https://pubmed.ncbi.nlm.nih.gov/28095074/",
    "doi": "10.1123/ijspp.2016-0574",
    "access": "abstract",
    "design": "systematic-review",
    "scope": "Adaptation à l’entraînement cycliste avec cadence basse imposée.",
    "sample": "Sept études retenues ; recherche documentaire arrêtée en avril 2016.",
    "finding": "Les auteurs ne trouvent pas de preuve solide de bénéfice de la basse cadence imposée ; ils ne proposent son utilisation qu’avec réserve.",
    "limitations": "Protocoles et participants hétérogènes. Résumé consulté ; évaluation intégrale et statut de publication à vérifier.",
    "applicability": "Ne permet pas de fixer une cadence optimale individuelle ni une augmentation de braquet."
  },
  {
    "pmid": "24550843",
    "year": 2014,
    "authors": "Kristoffersen et al.",
    "source": "https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2014.00034/full",
    "doi": "10.3389/fphys.2014.00034",
    "access": "selected-full-text-sections",
    "design": "randomized-trial",
    "scope": "Cadence imposée de 40 tr/min comparée au pédalage libre, à intensité modérée.",
    "sample": "22 cyclistes vétérans masculins très entraînés, âge moyen 47 ans ; intervention de 12 semaines.",
    "finding": "Pas d’amélioration significative des performances, de la capacité aérobie ou de la force des jambes dans le groupe à basse cadence.",
    "limitations": "Petit effectif, population très entraînée, protocole particulier ; comparaison des sections de méthodes et résultats, sans évaluation formelle du risque de biais.",
    "applicability": "Ne pas généraliser à toutes les cadences basses ni déduire une fréquence de pédalage personnelle."
  },
  {
    "pmid": "34360206",
    "year": 2021,
    "authors": "Mater, Clos et Lepers",
    "source": "https://pubmed.ncbi.nlm.nih.gov/34360206/",
    "doi": "10.3390/ijerph18157912",
    "access": "abstract",
    "design": "systematic-review",
    "scope": "Conséquences neuromusculaires de la cadence, fatigue aiguë et adaptations à l’entraînement.",
    "sample": "13 études, dont 11 sur la fatigabilité et 2 sur l’entraînement ; recherche jusqu’à fin 2020.",
    "finding": "Les auteurs soulignent l’incertitude sur le rôle de la cadence dans la fatigue et sur la meilleure cadence pour les adaptations neuromusculaires.",
    "limitations": "Peu d’interventions longitudinales ; populations et méthodes différentes. Résumé consulté.",
    "applicability": "Ne permet pas d’attribuer la fatigue à la cadence seule ni de choisir un objectif individuel."
  }
];
const ck=(ok,msg)=>{if(!ok)throw Error(msg)};
const textOK=s=>typeof s==='string'&&s.trim().length>0&&s.length<=2000;
export function validateReferenceNotes(rows=RECORDS){
 ck(Array.isArray(rows)&&rows.length>0&&rows.length<=100,'Références invalides');
 const ids=new Set();
 for(const r of rows){
 ck(r&&Object.keys(r).sort().join('|')==='access|applicability|authors|design|doi|finding|limitations|pmid|sample|scope|source|year'&&typeof r.pmid==='string'&&/^[1-9][0-9]{0,9}$/.test(r.pmid)&&!ids.has(r.pmid),'Identité de source invalide');ids.add(r.pmid);
 ck(Number.isInteger(r.year)&&r.year>=1900&&r.year<=2026&&['abstract','selected-full-text-sections'].includes(r.access)&&['systematic-review','randomized-trial'].includes(r.design),'Périmètre de lecture invalide');
 ck(typeof r.doi==='string'&&/^10\.[0-9]{4,9}\/[A-Za-z0-9.()/_-]+$/.test(r.doi)&&(r.source==='https://pubmed.ncbi.nlm.nih.gov/'+r.pmid+'/'||r.pmid==='24550843'&&r.source==='https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2014.00034/full'),'Source invalide');
 ck(['authors','scope','sample','finding','limitations','applicability'].every(k=>textOK(r[k])),'Fiche sans limites ou éléments de lecture');
 }
 return {records:rows.length,abstractOnly:rows.filter(r=>r.access==='abstract').length,selectedFullText:rows.filter(r=>r.access==='selected-full-text-sections').length,scientificReviewCompleted:false,riskOfBiasRated:false,publicationIntegrityIndependentlyVerified:false,exhaustive:false};
}
export function cadenceBrief(){
 const report=validateReferenceNotes();
 return {schema:'R11F-cadence-brief-v1',reviewedOn:'2026-12-15',notes:RECORDS.map(r=>({...r})),report,conclusion:'Les références consultées ne justifient pas de présenter la basse cadence imposée comme une méthode universellement supérieure. Elles ne démontrent pas non plus qu’une cadence précise est optimale pour chaque cycliste.',guardrail:'Conserver les objectifs de cadence existants ; aucune hausse du braquet ni modification de durée ne découle automatiquement de ces fiches.',personalCalibration:false,activePrescription:false,changeGrid:false};
}
export function runReferenceTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const rows=()=>cadenceBrief().notes;
 check('R11F : trois références avec périmètre de lecture explicite',()=>{let x=validateReferenceNotes();return x.records===3&&x.abstractOnly===2&&x.selectedFullText===1});
 check('R11F : résumé non présenté comme texte complet',()=>rows().filter(r=>r.access==='abstract').length===2);
 check('R11F : absence de cotation du risque de biais déclarée',()=>!cadenceBrief().report.riskOfBiasRated&&!cadenceBrief().report.scientificReviewCompleted);
 check('R11F : absence de contrôle indépendant du statut de publication déclarée',()=>!cadenceBrief().report.publicationIntegrityIndependentlyVerified);
 check('R11F : doublon refusé',()=>reject(()=>validateReferenceNotes([...rows(),rows()[0]])));
 check('R11F : absence de limites refusée',()=>{let r=rows();r[0].limitations='';return reject(()=>validateReferenceNotes(r))});
 check('R11F : URL incohérente refusée',()=>{let r=rows();r[0].source='https://example.com';return reject(()=>validateReferenceNotes(r))});
 check('R11F : promotion en lecture intégrale refusée',()=>{let r=rows();r[0].access='full-text-reviewed';return reject(()=>validateReferenceNotes(r))});
 check('R11F : notes renvoyées sans mutation de la source',()=>{let r=rows();r[0].finding='fake';return rows()[0].finding!=='fake'});
 check('R11F : aucune prescription ou modification de grille',()=>{let x=cadenceBrief();return !x.activePrescription&&!x.changeGrid&&!x.personalCalibration&&!x.report.exhaustive});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
