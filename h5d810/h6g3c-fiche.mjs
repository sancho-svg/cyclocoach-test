// H6-G3C: local print only. No storage or network access.
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const range=(v,u='')=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)?`${v[0]===v[1]?v[0]:v.join('–')}${u?' '+u:''}`:'Non estimé';
export function selectSheet(entry,items,day,{demo=false}={}){
 check(entry?.plan,'Prescription indisponible');
 if(demo){check(entry.state==='Prévision'&&entry.date>day,'Aperçu réservé à une prévision future');return {plan:entry.plan,date:entry.date,mode:'APERÇU — PRÉVISION NON CONFIRMÉE'};}
 check(entry.date===day&&entry.state==='Prescription du jour','Aucune prescription active aujourd’hui');
 const x=items.find(x=>!x.cancelled&&x.day===day);
 check(!x?.rideId,'Séance déjà associée');
 check(entry.plan.A.minutes>0,'Repos conseillé : aucune fiche de roulage');
 if(x?.departure){const v=x.revisions.at(-1)??{created:x.created,plan:x.plan};check(v.created===x.departure.revision,'Version confirmée invalide');return {plan:v.plan,date:day,mode:'VERSION CONFIRMÉE',confirmedAt:x.departure.confirmedAt};}
 // Use the current recalculation, not the saved original, before confirmation.
 return {plan:entry.plan,date:day,mode:'DU JOUR — NON CONFIRMÉE'};
}
export function sheetData(sheet){const p=sheet.plan,a=p.A;
 check(a?.minutes>0&&p.type!=='repos','Repos : aucune fiche de roulage');
 check(Array.isArray(a.blocks)&&a.blocks.length===3&&a.blocks.every(b=>Number.isFinite(b.minutes))&&a.blocks.reduce((n,b)=>n+b.minutes,0)===a.minutes,'Phases non imprimables');
 const indoor=p.environment==='indoor';
 check(indoor||Array.isArray(p.cadence)&&p.cadence.length===7&&p.cadence.every(c=>Number.isFinite(c.easy)&&Number.isFinite(c.hard)&&Array.isArray(c.target)&&c.target.length===2&&c.target.every(Number.isFinite)),'Grille de cadence incomplète');
 const main=a.blocks[1].instruction??'';
 const obs=main.match(/observer deux passages de 3 min à (.*?) puis (.*?) tr\/min/);
 const slope=main.match(/tronçon sûr et régulier de (.*?), si les conditions/);
 let instruction=indoor?'Résistance faible, pédalage souple.':p.type==='cadence'?'Terrain peu pentu : jusqu’à 3 × 5 min à la cible, 3 min souples entre les blocs.':p.type==='récupération'?'Terrain facile, sans accélération.': 'Effort régulier, conversation possible.';
 if(obs&&slope&&!indoor)instruction=`Option ${slope[1]} : 3 min à ${obs[1]} puis 3 min à ${obs[2]} tr/min, ≥3 min souples entre les deux. Dans le temps principal, sans accélérer. Renoncer si vent, trafic, inconfort ou FC instable. `+instruction;
 if(!['cadence','endurance','récupération'].includes(p.type)&&!indoor)throw Error('Type de séance non pris en charge par la fiche');
 return {mode:sheet.mode,date:sheet.date,type:p.type,minutes:a.minutes,km:range(a.km,'km'),gain:range(a.gain,'m'),hr:range(a.hr,'bpm'),phases:a.blocks.map(b=>[b.name,`${b.minutes} min`,range(b.hr)]),grid:indoor?[]:p.cadence.map(c=>[c.slope.replace(' et +',' +'),String(c.easy),range(c.target),String(c.hard)]),instruction,indoor,recovery:p.type==='récupération',fallback:p.B?.minutes?`B : ${p.B.minutes} min · ${range(p.B.hr,'bpm')} · C : repos`:'C : repos'};
}
export function renderSheet(host,data){const e=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;if(cls)n.className=cls;return n;};
 const table=(head,rows)=>{const t=e('table'),h=e('tr');head.forEach(v=>h.append(e('th',v)));t.append(h);rows.forEach(r=>{const tr=e('tr');r.forEach(v=>tr.append(e('td',v)));t.append(tr);});return t;};
 host.replaceChildren(e('h2','CycloCoach AI'),e('p',data.mode,'sheetMode'),e('p',`${data.date.split('-').reverse().join('/')} · ${data.type.toUpperCase()} · ${data.minutes} min`,'sheetSession'),e('p',`${data.km} · D+ ${data.gain} (estimations)`),e('p',`FC principale : ${data.hr}`,'sheetHR'),table(['Phase','Durée','FC bpm'],data.phases));
 if(data.grid.length){host.append(e('h3','CADENCE · tr/min'),table(['Pente','+ dent','Cible','− dent'],data.grid),e('p','+ = plus facile · − = plus dur. Dès 8 %, anticiper.','sheetSmall'));if(data.recovery)host.append(e('p','Récupération : ne pas forcer les cibles.','sheetSmall'));}else host.append(e('p','Home trainer : ne pas appliquer les pentes route.'));
 host.append(e('p',data.instruction,'sheetInstruction'),e('p',data.fallback,'sheetSmall'),e('p','Priorité à la FC et au confort. Arrêter si douleur ou malaise.','sheetSafety'));
}
