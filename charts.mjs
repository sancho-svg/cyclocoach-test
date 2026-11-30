import {labels} from './sport.mjs';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function niceStep(raw){const base=10**Math.floor(Math.log10(raw));return ([1,2,2.5,5,10].find(x=>x*base>=raw)||10)*base;}
export function chart(title,rows,unit){
 const sorted=rows.filter(r=>Number.isFinite(Date.parse(r[0]))).sort((a,b)=>Date.parse(a[0])-Date.parse(b[0]));
 const valid=sorted.filter(r=>Number.isFinite(r[1]));
 if(!valid.length)return `<div class="chart-panel"><h4>${esc(title)}</h4><p>Données insuffisantes.</p></div>`;
 const min=Math.min(...valid.map(r=>r[1])),max=Math.max(...valid.map(r=>r[1])),pad=Math.max((max-min)*.12,Math.abs(max)*.02,.01),step=niceStep((max-min+2*pad)/4),lo=Math.floor((min-pad)/step)*step,hi=Math.ceil((max+pad)/step)*step,start=Date.parse(valid[0][0]),end=Date.parse(valid.at(-1)[0]);
 const xy=r=>[start===end?200:64+306*(Date.parse(r[0])-start)/(end-start),140-110*(r[1]-lo)/(hi-lo)];
 const fmt=v=>v.toLocaleString('fr-FR',{maximumFractionDigits:2});
 let segments=[[]];for(const r of sorted){if(Number.isFinite(r[1]))segments.at(-1).push(xy(r).join(','));else segments.push([]);}
 const ticks=Array.from({length:Math.round((hi-lo)/step)+1},(_,i)=>{const y=30+110*i*step/(hi-lo);return `<line x1="64" x2="370" y1="${y}" y2="${y}" stroke="#dce5ef"/><text x="57" y="${y+4}" text-anchor="end">${fmt(hi-i*step)}</text>`}).join('');
 const dates=start===end?[valid[0]]:[valid[0],valid.at(-1)];
 return `<div class="chart-panel"><h4>${esc(title)} <small>(${esc(unit)})</small></h4><div class="chart-value">${fmt(valid.at(-1)[1])} <small>${esc(unit)}</small></div><svg viewBox="0 0 390 172" width="100%" role="img" aria-label="${esc(title)}"><g fill="#52677b" font-size="11">${ticks}${dates.map((r,i)=>`<text x="${start===end?200:i?370:64}" y="160" text-anchor="${start===end?'middle':i?'end':'start'}">${esc(r[0].slice(0,10))}</text>`).join('')}</g>${segments.filter(p=>p.length>1).map(p=>`<polyline points="${p.join(' ')}" fill="none" stroke="#2674bd" stroke-width="2.5" stroke-linejoin="round"/>`).join('')}${valid.map(r=>{const [x,y]=xy(r);return `<circle cx="${x}" cy="${y}" r="4" fill="#2674bd" stroke="white" stroke-width="1.5"><title>${esc(r[0].slice(0,10))} : ${fmt(r[1])} ${esc(unit)}</title></circle>`}).join('')}</svg><p>${valid.length===1?'Une seule mesure : pas encore de tendance. · ':''}${valid.length} mesure(s) · Dernière : ${esc(valid.at(-1)[0].slice(0,10))}</p></div>`;
}
export function charts(rs,months,weights,coefficient){
 const rides=[...rs].sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
 const metrics=[['speed','Vitesse','km/h'],['hr','FC','bpm'],['cadence','Cadence','tr/min'],['vam','VAM','m/h'],['vamHr','VAM/FC','m/h/bpm']];
 const options=(values)=>values.map(([v,l])=>`<option value="${v}">${esc(l)}</option>`).join('');
 const data=rides.map(r=>({date:r.date,bands:r.bands}));
 const payload=esc(JSON.stringify(data));
 return `<h2>Courbes de progression</h2><p>Mesures observées. Les variations dépendent aussi du parcours et de la météo.</p><div class="progress-explorer" data-rides="${payload}"><div class="progress-banner"><small>PERFORMANCE PERSONNELLE</small><h3>Explorer mes progrès</h3></div><div class="progress-controls"><label>Pente<select id="chartSlope">${options(labels.map((l,i)=>[i,l]))}</select></label><label>Indicateur<select id="chartMetric">${options(metrics.map(([k,l])=>[k,l]))}</select></label><label>Période<select id="chartPeriod">${options([['all','Tout l’historique'],['30','30 jours'],['90','90 jours'],['365','365 jours']])}</select></label></div><div id="progressResult">${progressSelection(data,0,'speed','all')}</div></div>${trendSummary(data)}<details><summary>Autres courbes globales</summary>${chart('Distance mensuelle',months.map(m=>[m.month+'-01',m.km]),'km')}${chart('Dénivelé mensuel',months.map(m=>[m.month+'-01',m.gain]),'m')}${chart('Vitesse moyenne',rides.map(r=>[r.date,r.summary.speed]),'km/h')}${chart('Fréquence cardiaque',rides.map(r=>[r.date,r.summary.hr]),'bpm')}${chart('Coefficient relatif',rides.map(r=>[r.date,coefficient(r)]),'base 100')}${chart('Poids',weights.map(w=>[w.date,w.kg]),'kg')}</details>`;
}
export function progressSelection(rides,index,key,period,now=Date.now()){
 const meta={speed:['Vitesse','km/h'],hr:['FC','bpm'],cadence:['Cadence','tr/min'],vam:['VAM','m/h'],vamHr:['VAM/FC','m/h/bpm']}[key];
 if(!meta||!labels[index])return '';
 if(index===0&&['vam','vamHr'].includes(key))return '<p>Indicateur non applicable sur le plat.</p>';
 const rows=rides.filter(r=>Date.parse(r.date)<=now&&(period==='all'||Date.parse(r.date)>=now-Number(period)*86400000)).map(r=>{const b=r.bands?.find(b=>b.label===labels[index]);return [r.date,b?.seconds>=120&&(key!=='cadence'||b.cadenceCoverage>=80)?b[key]:null]}).sort((a,b)=>Date.parse(a[0])-Date.parse(b[0]));
 const valid=rows.filter(r=>Number.isFinite(r[1]));const first=valid[0]?.[1],last=valid.at(-1)?.[1];const delta=valid.length>=2&&first!==0?100*(last-first)/first:null;
 return `<div class="progress-summary"><div><small>Mesures valides</small><strong>${valid.length}/${rows.length}</strong></div><div><small>Écart première / dernière</small><strong>${delta===null?'—':(delta>0?'+':'')+delta.toLocaleString('fr-FR',{maximumFractionDigits:1})+' %'}</strong></div></div>${chart(meta[0]+' · '+labels[index],rows,meta[1])}<small>Minimum 2 min par pente et sortie ; cadence couverte à 80 % minimum. Écart descriptif, pas une preuve de progression physique.</small>`;
}

export function trendSummary(rides){const rows=labels.map((label,i)=>{const key=i?'vam':'speed';const v=rides.map(r=>r.bands?.[i]).filter(b=>b?.seconds>=120&&Number.isFinite(b[key])&&b[key]>0);const change=v.length>=4?100*(v.slice(-2).reduce((s,b)=>s+b[key],0)/v.slice(0,2).reduce((s,b)=>s+b[key],0)-1):null;return `<tr><td>${label}</td><td>${i?'VAM':'Vitesse'}</td><td>${v.length}</td><td>${change===null?'Insuffisant':(change>0?'+':'')+change.toLocaleString('fr-FR',{maximumFractionDigits:1})+' %'}</td></tr>`;});return `<h3>Synthèse des évolutions observées</h3><table><tr><th>Pente</th><th>Mesure</th><th>Sorties</th><th>Écart</th></tr>${rows.join('')}</table><p>Historique entier : deux premières contre deux dernières mesures admissibles, sans chevauchement. Variations descriptives, non corrigées du parcours, de la FC ou de la météo.</p>`;}
