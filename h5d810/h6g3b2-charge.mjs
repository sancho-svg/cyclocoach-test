// Shared presentation only: recoveryOverview remains the sole source of these values.
export function chargeDetails(r, instant){
 const t=new Date(instant);if(!Number.isFinite(t.getTime()))throw Error('Instant de calcul invalide');
 const windows=r.windows.map(w=>({...w,eligible:w.week>0&&w.rides>=2&&w.coverage>=.8&&w.points!==null}));
 const baseline=windows.filter(w=>w.eligible);
 const delta=Number.isFinite(r.reference)&&r.reference>0&&Number.isFinite(windows[0].points)?100*(windows[0].points/r.reference-1):null;
 return {instant:t.toISOString(),windows,baseline:baseline.map(w=>w.week),reference:r.reference,delta,elevated:r.elevated===true};
}
const fmt=(x,n=2)=>Number.isFinite(x)?x.toLocaleString('fr-FR',{maximumFractionDigits:n}):'—';
const date=x=>new Date(x).toLocaleString('fr-FR',{timeZoneName:'short',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});
export function renderChargeDetails(host,r,instant){
 const d=chargeDetails(r,instant);host.replaceChildren();
 const add=(tag,s,parent=host)=>{const e=host.ownerDocument.createElement(tag);e.textContent=s;parent.append(e);return e;};
 add('h3','Détail de la charge · H6-G3B2');
 add('p',`Calcul au ${date(d.instant)} · Heure locale du téléphone.`);
 add('p',`Charge récente : ${fmt(d.windows[0].points)} pts · Référence : ${fmt(d.reference)} pts · Écart : ${d.delta===null?'non calculable':(d.delta>0?'+':'')+fmt(d.delta,1)+' %'}.`);
 const scroll=add('div','');scroll.className='scroll';scroll.style.overflowX='auto';const table=add('table','',scroll);
 const head=add('tr','',table);for(const x of ['Fenêtre','Points','Séances','FC valide','Référence'])add('th',x,head);
 for(const w of d.windows){const row=add('tr','',table);for(const x of [`${w.week*7}–${(w.week+1)*7} j`,fmt(w.points),String(w.rides),w.coverage===null?'—':fmt(w.coverage*100,1)+' %',w.week===0?'Charge récente':w.eligible?'Retenue':'Exclue'])add('td',x,row);}
 add('p',`Référence : ${d.baseline.length}/3 semaines antérieures admissibles (au moins 2 séances et 80 % de couverture FC par semaine, points disponibles). ${d.reference===null?'Moins de deux semaines : référence indisponible.':d.baseline.length===2?'Référence calculée sur seulement deux semaines.':'Référence calculée sur trois semaines.'}`);
 add('p','Les fenêtres couvrent des périodes de 7 × 24 heures à partir de l’instant indiqué. Les séances sont classées selon leur heure de fin ; une séance peut changer de fenêtre ou quitter les 28 jours sans nouvel import. La référence peut alors changer.');
 add('p',d.elevated?'Signal de charge élevée selon la règle du moteur.': 'Pas de signal de charge élevée selon la règle du moteur ; cela ne garantit pas une récupération suffisante.');
 add('p','Indicateurs descriptifs, non médicaux. Aucun changement de formule ni de seuil.');
 return d;
}
