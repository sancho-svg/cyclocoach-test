function trainingContext(trend,feel){
 const ck=(v,m)=>{if(!v)throw Error(m)},valid=x=>x===null||(typeof x==='number'&&Number.isFinite(x)&&x>=0);
 ck(trend?.schema==='R10N-local-trends-v1'&&trend.zone==='Europe/Paris'&&trend.cyclingOnly===true&&trend.modelConditional===true&&trend.imputed===false&&trend.activePrescription===false&&Array.isArray(trend.rows)&&trend.rows.length===43,'Source non admissible');
 const keys=['fatigue','legs','sleep','stress','health'];
 const options={fatigue:['unknown','low','moderate','high'],legs:['unknown','fresh','heavy','pain'],sleep:['unknown','good','average','poor'],stress:['unknown','low','moderate','high'],health:['unknown','usual','unwell','warning']};
 ck(feel&&Object.keys(feel).sort().join('|')===[...keys].sort().join('|')&&keys.every(k=>options[k].includes(feel[k])),'Ressenti invalide');
 const periods={};for(const [k,n] of [['recent',7],['medium',28],['long',42]]){
  const p=trend.periods[k];ck(p.days===n&&Number.isInteger(p.confirmedDays)&&p.confirmedDays>=0&&p.confirmedDays<=n&&Number.isInteger(p.recordedDays)&&p.recordedDays>=0&&p.recordedDays<=n&&[p.meanLower,p.meanUpper,p.recordedLower,p.recordedUpper].every(valid)&&(p.meanUpper===null||p.meanLower!==null&&p.meanUpper>=p.meanLower)&&(p.confirmedDays===n||p.meanLower===null&&p.meanUpper===null),'Période incohérente');
  periods[k]={days:n,confirmedDays:p.confirmedDays,recordedDays:p.recordedDays,meanLower:p.meanLower,meanUpper:p.meanUpper,recordedLower:p.recordedLower,recordedUpper:p.recordedUpper};
 }
 const direction=trend.comparison35.direction;ck(['higher','lower','equal','overlap','unknown'].includes(direction),'Tendance invalide');
 ck(direction==='unknown'||periods.recent.confirmedDays===7&&trend.periods.previous35.confirmedDays===35&&periods.long.confirmedDays===42&&[trend.comparison35.differenceLower,trend.comparison35.differenceUpper].every(Number.isFinite),'Tendance sans preuve');
 const today=trend.rows[42],yesterday=trend.rows[41];ck(today.status==='today-open'&&today.closed===false&&Number.isInteger(today.recordedSessions)&&today.recordedSessions>=0,'Jour courant invalide');
 const flags=[];
 if(feel.health==='warning')flags.push('warning-symptoms');
 if(feel.health==='unwell')flags.push('unwell');
 if(feel.legs==='pain')flags.push('pain');
 if(feel.fatigue==='high')flags.push('high-fatigue-reported');
 if(feel.legs==='heavy')flags.push('heavy-legs-reported');
 if(feel.sleep==='poor')flags.push('poor-sleep-reported');
 if(feel.stress==='high')flags.push('high-stress-reported');
 if(keys.some(k=>feel[k]==='unknown'))flags.push('incomplete-feelings');
 if(direction==='higher')flags.push('higher-recent-load');
 if(direction==='unknown'||direction==='overlap')flags.push('load-trend-undetermined');
 if(today.recordedSessions>0)flags.push('activity-already-recorded-today');
 if(yesterday.recordedSessions>0)flags.push('activity-recorded-yesterday');
 const caution=flags.includes('warning-symptoms')?'stop-and-seek-medical-help':flags.some(f=>['unwell','pain','high-fatigue-reported'].includes(f))?'defer-intensity-review':flags.some(f=>['heavy-legs-reported','poor-sleep-reported','high-stress-reported','higher-recent-load','activity-already-recorded-today'].includes(f))?'review-before-intensity':flags.some(f=>['incomplete-feelings','load-trend-undetermined'].includes(f))?'insufficient-context':'no-reported-alert';
 return {schema:'R10R-training-context-v1',periods,direction,feel:{...feel},flags,caution,todayRecorded:today.recordedSessions,calendarConfirmedDays:trend.confirmedDays,modelConditional:true,cyclingOnly:true,fitnessEstimated:false,fatigueEstimated:false,recoveryEstimated:false,activePrescription:false,persisted:false};
}
export {trainingContext};
