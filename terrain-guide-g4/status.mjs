function cadenceStatus(view){
 if(view?.linked!==true)return 'gatt-unlinked';
 if(view.valid===true&&typeof view.value==='number'&&Number.isFinite(view.value)&&view.value>=15&&view.value<=220)return 'measured';
 if(view.valid===true)return 'invalid';
 if(view.detail==='aucun tour récent')return 'no-recent-crank';
 if(view.detail==='signal perdu')return 'packet-stale';
 if(['invalide','horloge invalide','sans cadence'].includes(view.detail))return 'invalid';
 return 'waiting';
}
function cadenceReport(rows){
 const counts=Object.fromEntries(['gatt-unlinked','measured','no-recent-crank','packet-stale','invalid','waiting','unknown'].map(k=>[k,0]));
 let gaps=0,last=-1,firstMeasuredSecond=null;
 for(const r of rows){
 if(!Number.isSafeInteger(r.second)||r.second<=last)throw Error('Chronologie invalide');
 gaps+=r.second-last-1;last=r.second;
 const s=Object.hasOwn(counts,r.cadenceState)?r.cadenceState:'unknown';
 counts[s]++;
 if(s==='measured'&&firstMeasuredSecond===null)firstMeasuredSecond=r.second;
 }
 return {rows:rows.length,counts,missingRows:gaps,firstMeasuredSecond,coastingProven:false,secondsAreSampleSlots:true};
}
function runStatusTests(){
 const v={linked:true,valid:false,value:null,detail:'aucun tour récent'},r=(second,cadenceState)=>({second,cadenceState}),cases=[
 ['Absence de liaison prioritaire',()=>cadenceStatus({...v,linked:false})==='gatt-unlinked'],
 ['Cadence valide préservée',()=>cadenceStatus({...v,valid:true,value:92})==='measured'],
 ['Cadence hors plage refusée',()=>cadenceStatus({...v,valid:true,value:0})==='invalid'],
 ['Aucun tour récent distinct',()=>cadenceStatus(v)==='no-recent-crank'],
 ['Paquets anciens distingués',()=>cadenceStatus({...v,detail:'signal perdu'})==='packet-stale'],
 ['Trame invalide distinguée',()=>cadenceStatus({...v,detail:'invalide'})==='invalid'],
 ['Attente initiale distinguée',()=>cadenceStatus({...v,detail:'attente'})==='waiting'],
 ['Aucun zéro inventé',()=>cadenceStatus({...v,valid:false,value:0})==='no-recent-crank'],
 ['Comptage exact des créneaux',()=>{let q=cadenceReport([r(0,'measured'),r(1,'no-recent-crank'),r(2,'packet-stale')]);return q.rows===3&&q.counts.measured===1&&q.counts['no-recent-crank']===1&&q.counts['packet-stale']===1&&q.missingRows===0}],
 ['Créneau absent non assimilé à une déconnexion',()=>{let q=cadenceReport([r(0,'measured'),r(3,'gatt-unlinked')]);return q.missingRows===2&&q.counts['gatt-unlinked']===1}],
 ['Aucune preuve de roue libre',()=>cadenceReport([r(0,'no-recent-crank')]).coastingProven===false],
 ['Premier échantillon valide',()=>cadenceReport([r(0,'waiting'),r(1,'gatt-unlinked'),r(2,'measured')]).firstMeasuredSecond===2],
 ['Chronologie dupliquée refusée',()=>{try{cadenceReport([r(0,'waiting'),r(0,'measured')]);return false}catch{return true}}],
 ['Rapport vide sans données inventées',()=>{let q=cadenceReport([]);return q.rows===0&&q.firstMeasuredSecond===null&&q.missingRows===0}]
 ];
 const checks=cases.map(([name,f])=>{try{return {name,ok:f()===true}}catch(e){return {name,ok:false}}});return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export {cadenceStatus,cadenceReport,runStatusTests};
