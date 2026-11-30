// Rolling calendar-day reports; missing measurements remain unknown.
export function periodReport(rides,days=30,now=new Date()){
 if(![7,30,90,365].includes(days))throw Error('Période invalide');
 const end=new Date(now);end.setHours(0,0,0,0);end.setDate(end.getDate()+1);
 const start=new Date(end);start.setDate(start.getDate()-days);const prior=new Date(start);prior.setDate(prior.getDate()-days);
 const stamp=r=>/^\d{4}-\d{2}-\d{2}$/.test(r.date)?new Date(r.date+'T00:00:00').getTime():Date.parse(r.date);
 const aggregate=(a,b)=>{const rows=rides.filter(r=>stamp(r)>=+a&&stamp(r)<+b&&stamp(r)<=+now);const out={count:rows.length};for(const k of ['km','gain','seconds']){const v=rows.map(r=>r.summary?.[k]).filter(x=>Number.isFinite(x)&&x>=0);out[k]=v.length?v.reduce((s,x)=>s+x,0):null;out[k+'Count']=v.length;}return out;};
 const current=aggregate(start,end),previous=aggregate(prior,start),changes={};for(const k of ['km','gain','seconds'])changes[k]=current.count&&previous.count&&current[k+'Count']===current.count&&previous[k+'Count']===previous.count&&previous[k]>0?100*(current[k]/previous[k]-1):null;
 return {current,previous,changes,start,end,prior,now:new Date(now)};
}

// Descriptive guidance only: volume is not fitness and missing rides are not rest.
export function periodGuidance(p,fit=[]){
 const notes=[];
 if(!p.current.count)return ['Aucune sortie enregistrée sur cette période : vérifier l’historique avant de conclure.'];
 if(Object.values(p.changes).every(x=>x===null))notes.push('Comparaison de volume insuffisante : compléter l’historique avant de modifier la charge.');
 else if(p.changes.seconds>=30)notes.push('Durée enregistrée en hausse d’au moins 30 % : vérifier la récupération avec le coach avant d’augmenter la charge.');
 else if(p.changes.seconds<=-30&&p.changes.seconds!==null)notes.push('Durée enregistrée en baisse d’au moins 30 % : vérifier le contexte et la régularité, sans chercher à rattraper le volume.');
 const rows=fit.filter(r=>Date.parse(r.date)>=+p.start&&Date.parse(r.date)<+p.end&&Date.parse(r.date)<=+p.now);
 const groups=new Map();
 for(const r of rows)for(const b of r.bands??[]){if(b.seconds>=120&&b.cadenceCoverage>=80&&Number.isFinite(b.below)){const a=groups.get(b.label)??[];a.push(b.below);groups.set(b.label,a);}}
 for(const [label,a] of groups)if(a.length>=2&&a.filter(x=>x>=25).length>=Math.max(2,Math.ceil(a.length*2/3)))notes.push(`${label} : seuil bas souvent franchi sur plusieurs sorties ; essayer un braquet plus facile plus tôt, sans forcer.`);
 if(!notes.length)notes.push('Conserver une pratique régulière et adapter les séances à la récupération ; aucune modification automatique de la grille.');
 return notes;
}
